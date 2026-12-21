# API 서버 운영 가이드 (사무실 PC)

공지·제작 사례·문의·파일을 관리하는 API 서버를 사무실 PC에서 상시 운영하기 위한 설정 문서입니다.

```
방문자 ──▶ www.ochi.trade (Render 정적 사이트)
              │  공지·제작 사례 읽기, 문의 저장, 관리자 화면(/admin)
              ▼
         api.ochi.trade (Cloudflare) ──터널──▶ 사무실 PC cloudflared
                                                    │
                                                    ▼
                                    127.0.0.1:4000  ochi-api (pm2)
                                                    │
                                    PostgreSQL ochi_community / 스키마 ochi
                                    업로드 파일 server\storage\uploads
```

- 서버는 PC 안(127.0.0.1)에서만 열리고, 외부 접속은 Cloudflare Tunnel로만 들어옵니다. 공유기 포트 개방은 필요 없습니다.
- API 서버가 꺼져 있어도 홈페이지는 `public/data/*.json`으로 공지·제작 사례를 보여 주고, 문의는 메일(EmailJS)로 접수됩니다. 단, 그동안 관리자 화면과 문의 저장은 동작하지 않습니다.

---

## 1. 사전 준비

| 항목 | 내용 |
|---|---|
| Node.js | 22 LTS (`node -v` 로 확인) |
| PostgreSQL | 설치 완료. DB `ochi_community`, 사용자 `ochi_app`, 스키마 `ochi` |
| PC 전원 | 제어판 → 전원 옵션에서 **절전 모드 '안 함'**, 네트워크 어댑터 속성 → 전원 관리에서 **'전원 절약을 위해 이 장치를 끌 수 있음' 해제** |
| Windows 업데이트 | 사용 시간(업무 시간) 설정. 업데이트 후 재부팅되어도 아래 4-2, 5번 설정으로 자동 복구 |

### DB 준비 (최초 1회, pgAdmin Query Tool 또는 SQL Shell에서 postgres 계정으로)
```sql
CREATE USER ochi_app WITH PASSWORD '영문숫자비밀번호';
CREATE SCHEMA ochi AUTHORIZATION ochi_app;
GRANT CREATE ON DATABASE ochi_community TO ochi_app;  -- 마이그레이션·복원 시 필요
```
비밀번호에는 `@ : / # % ?` 를 쓰지 마세요 (`DATABASE_URL`에 그대로 들어감).

## 2. 서버 설정 파일 `server\.env`

```powershell
cd C:\FREE\ochi-enterprise\server
copy env.template .env
```
메모장으로 열어 아래 값을 채웁니다. **이 파일은 GitHub에 올라가지 않으며, 다른 곳에 복사·공유하지 마세요.**

| 변수 | 값 |
|---|---|
| `DATABASE_URL` | `postgres://ochi_app:비밀번호@127.0.0.1:5432/ochi_community` |
| `DB_SCHEMA` | `ochi` |
| `CORS_ORIGINS` | `https://www.ochi.trade,https://ochi.trade,http://localhost:5164` |
| `ADMIN_USERNAME` | `ochi_admin` |
| `ADMIN_PASSWORD` | 12자 이상 (짧으면 서버가 시작되지 않음) |
| `BACKUP_DIR` / `BACKUP_KEEP` | `C:\FREE\bak` / `12` |
| `ACCESS_LOG_KEEP_DAYS` / `AUDIT_LOG_KEEP_DAYS` | `90` / `365` (비우면 기본값) |

## 3. 최초 설치

```powershell
cd C:\FREE\ochi-enterprise\server
npm ci
npm run db:migrate        # 적용 완료: 001_init.sql
npm run db:import-json    # 공지 10건, 제작 사례 6건, 새 파일 7개 (최초 1회)
npm run build             # dist\ 생성
```

> `db:import-json`은 같은 id가 이미 있으면 건너뜁니다. 관리자 화면에서 고친 내용이 JSON으로 덮어써지지 않도록 하기 위함이며, 다시 실행해도 안전합니다.

## 4. pm2로 상시 실행

### 4-1. 실행
```powershell
npm install -g pm2
cd C:\FREE\ochi-enterprise\server
pm2 start ecosystem.config.cjs
pm2 save
```
- 확인: 브라우저에서 http://127.0.0.1:4000/api/health → `{"ok":true,"db":true}`
- 상태: `pm2 status` / 로그: `pm2 logs ochi-api` (파일은 `server\logs\`)
- 로그가 계속 쌓이지 않도록(선택): `pm2 install pm2-logrotate`

### 4-2. PC가 재부팅되면 자동 실행 (작업 스케줄러)
pm2는 Windows에서 스스로 자동 시작되지 않으므로, 부팅 시 `pm2 resurrect`(마지막 `pm2 save` 상태 복원)를 실행하게 합니다.

1. pm2 위치 확인: `(Get-Command pm2).Source` → 보통 `C:\Users\<사용자>\AppData\Roaming\npm\pm2.cmd`
2. 작업 스케줄러 → **작업 만들기**
   - 일반: 이름 `ochi-api 자동 시작`, **사용자의 로그온 여부에 관계없이 실행** 선택 (pm2를 설치한 같은 Windows 계정)
   - 트리거: **시작할 때**, 지연 시간 **1분** (PostgreSQL이 먼저 켜지도록)
   - 동작: 프로그램 `C:\Users\<사용자>\AppData\Roaming\npm\pm2.cmd`, 인수 `resurrect`
   - 조건: '컴퓨터의 AC 전원이 켜져 있는 경우에만' 해제
3. 저장할 때 Windows 계정 비밀번호를 입력합니다.
4. PC를 재부팅한 뒤 로그인하지 않은 상태로 1~2분 기다렸다가, 다른 PC나 휴대폰에서 `https://api.ochi.trade/api/health` 가 열리는지 확인합니다.

## 5. Cloudflare Tunnel (api.ochi.trade)

1. Cloudflare 대시보드 → **Zero Trust → Networks → Tunnels → Create a tunnel** → `Cloudflared` 선택, 이름 예: `ochi-office`
2. **Windows** 탭에 나오는 설치 명령(관리자 PowerShell)을 사무실 PC에서 실행합니다.
   cloudflared가 **Windows 서비스**로 설치되어 부팅 시 자동 실행됩니다. (명령 속 토큰은 비밀값이니 공유 금지)
3. **Public Hostname** 추가
   | 항목 | 값 |
   |---|---|
   | Subdomain | `api` |
   | Domain | `ochi.trade` |
   | Service Type | `HTTP` |
   | URL | `127.0.0.1:4000` |
4. 확인: `https://api.ochi.trade/api/health` → `{"ok":true,"db":true}`

**주의**
- `www.ochi.trade`·`ochi.trade` 는 터널에 연결하지 않습니다. 홈페이지는 Render에 있으므로 DNS(CNAME)로 Render에 연결합니다 (6번).
- 원격 데스크톱(3389)을 터널 Public Hostname으로 공개하지 마세요. 사무실 내부에서는 내부 IP로 접속합니다.
- 같은 PC에 Cloudflare **WARP**(1.1.1.1 앱)를 함께 켜 두면 원격 데스크톱·네트워크가 끊길 수 있습니다. 터널에는 WARP가 필요 없습니다.

## 6. Render (홈페이지) 설정

1. Render → 사이트 → **Environment** 에 추가
   ```
   VITE_API_BASE_URL=https://api.ochi.trade
   ```
2. `VITE_` 값은 빌드할 때 들어가므로 **Manual Deploy → Clear build cache & deploy** 로 다시 배포합니다.
3. **Custom Domains** 에 `www.ochi.trade`(와 `ochi.trade`)를 추가하고, Render가 안내하는 값으로 Cloudflare DNS에 레코드를 만듭니다. 인증서 발급이 끝날 때까지는 Cloudflare 프록시를 **DNS only(회색 구름)** 로 두는 것이 안전합니다.
4. 확인
   - 홈페이지 공지·제작 사례 이미지 주소가 `https://api.ochi.trade/api/files/...` 인지 (F12 → Network)
   - `https://www.ochi.trade/admin` 로그인 → 대시보드 표시
   - 문의 1건 보내기 → 관리자 문의 보드에 표시

## 7. 월간 백업 (매월 1일 03:00)

수동 실행: `cd C:\FREE\ochi-enterprise\server; npm run backup`
- `C:\FREE\bak\db\ochi_날짜.dump` (DB 전체), `C:\FREE\bak\uploads\uploads_날짜.zip` (업로드 파일)
- 최근 12개만 남기고 오래된 백업은 자동 삭제, 결과는 `C:\FREE\bak\backup.log`

### 작업 스케줄러 등록
작업 만들기 → 이름 `ochi 월간 백업`, **사용자의 로그온 여부에 관계없이 실행**
- 트리거: **매월**, 모든 월, 일 **1**, 시작 **03:00**
- 동작: 프로그램 `powershell.exe`, 인수
  ```
  -NoProfile -ExecutionPolicy Bypass -File "C:\FREE\ochi-enterprise\server\scripts\backup.ps1"
  ```
- 설정: '예약된 시작 시간을 놓친 경우 가능한 대로 빨리 작업 시작' 체크 (그 시간에 PC가 꺼져 있었을 때)
- 등록 후 작업을 우클릭 → **실행** 으로 한 번 돌려 보고 `backup.log` 를 확인합니다.

> 백업이 같은 PC에만 있으면 PC 고장 시 함께 사라집니다. 몇 달에 한 번은 `C:\FREE\bak` 을 외장 디스크나 클라우드 드라이브에 복사해 두세요. 월 1회 백업이므로 최대 한 달치 데이터가 유실될 수 있습니다.

### 복원 (장애 시)
```powershell
pm2 stop ochi-api
# DB: 백업 시점으로 되돌림 (현재 데이터는 사라짐)
& "C:\Program Files\PostgreSQL\<버전>\bin\pg_restore.exe" --clean --if-exists --no-owner --dbname="postgres://ochi_app:비밀번호@127.0.0.1:5432/ochi_community" "C:\FREE\bak\db\ochi_날짜.dump"
# 업로드 파일: DB와 같은 날짜의 압축본을 풀기
Expand-Archive -Path "C:\FREE\bak\uploads\uploads_날짜.zip" -DestinationPath "C:\FREE\ochi-enterprise\server\storage\uploads" -Force
pm2 start ochi-api
```
DB와 업로드 파일은 **반드시 같은 날짜** 것으로 함께 복원합니다.

## 8. 코드 업데이트 반영

```powershell
cd C:\FREE\ochi-enterprise
git pull
cd server
npm ci
npm run db:migrate     # 새 마이그레이션이 있을 때만 적용, 없으면 '최신 상태'
npm run build
pm2 restart ochi-api
```
홈페이지(src/) 변경은 GitHub에 올리면 Render가 다시 배포합니다.

## 9. 관리자 계정

- 주소: `https://www.ochi.trade/admin`, 아이디 `ochi_admin`
- 로그인은 최대 12시간 유지, 2시간 동안 아무 동작이 없으면 자동 로그아웃
- 같은 IP에서 15분 동안 로그인 10회 실패 시 잠시 차단
- **비밀번호 변경**: `server\.env` 의 `ADMIN_PASSWORD` 수정 → `pm2 restart ochi-api` (기존 로그인은 모두 해제됨)

## 10. 데이터 보관 정책

| 데이터 | 보관 |
|---|---|
| 문의·견적 | 접수일로부터 **3년** 후 자동 파기 (서버가 하루 1번 정리). 관리자 대시보드에 90일 내 파기 예정 건수 표시. 관리자가 삭제하면 즉시 삭제 |
| 공지·제작 사례 | 관리자 화면에서 삭제해도 DB에는 삭제 표시로 남음 (복구 가능) |
| 업로드 파일 | 사용 중이 아닌 파일만 삭제 가능. 삭제 시 즉시 지워짐 |
| 백업 | 최근 12개월분 |
| 접속 로그 (파일) | 90일 (`ACCESS_LOG_KEEP_DAYS`) |
| 보안·감사 로그 (DB) | 365일 (`AUDIT_LOG_KEEP_DAYS`). 개인정보처리시스템 접속 기록 법정 최소 1년 |

## 10-1. 로그 (해킹 추적·관리자 접속 기록)

| 종류 | 위치 | 내용 |
|---|---|---|
| 접속 로그 | `server\logs\access-YYYY-MM-DD.log` (하루 1파일, JSON 한 줄씩) | 모든 요청: 시각, IP, 국가(Cloudflare), 메서드, 경로, 응답 코드, 처리 시간(ms), 관리자 아이디, 브라우저 정보 |
| 보안·감사 로그 | DB `audit_logs`, 관리자 화면 **보안 로그** 메뉴 | 로그인 성공·실패·차단, 로그아웃, 세션 무효, 로그인 없이 관리자 API 접근, 위조 요청 차단, 문의 과다·스팸 차단, 관리자 작업(문의 목록·열람·변경·삭제, 공지·제작 사례·파일 등록·수정·삭제) |
| 서버 실행 로그 | `server\logs\out.log`, `error.log` (pm2) | 시작·종료, 오류 |

- 비밀번호·쿠키·요청 본문은 기록하지 않습니다. 관리자 API는 검색어가 개인정보일 수 있어 쿼리 문자열을 빼고 기록합니다.
- 관리자 대시보드의 **보안 (최근 24시간)** 카드에서 로그인 실패·차단 건수와 의심 IP를 확인할 수 있습니다. IP를 누르면 그 IP의 기록만 봅니다.
- 접속 로그에서 특정 IP 찾기 (서버 PC):
  ```powershell
  Select-String -Path C:\FREE\ochi-enterprise\server\logs\access-*.log -Pattern '"ip":"1.2.3.4"'
  ```
- 스캔 흔적 찾기 (없는 주소 요청):
  ```powershell
  Select-String -Path C:\FREE\ochi-enterprise\server\logs\access-*.log -Pattern '"status":404'
  ```
- 의심 IP는 Cloudflare 대시보드 → Security → WAF → Tools(IP Access Rules)에서 차단할 수 있습니다.
- 개인정보 안전성 확보조치 기준에 따라 **월 1회 이상** 보안 로그에서 관리자 접속·문의 열람 기록을 점검하세요.

## 11. 문제 해결

| 증상 | 확인 |
|---|---|
| `시작 실패: ADMIN_PASSWORD 는 12자 이상` | `server\.env` 비밀번호 길이 |
| `password 인증을 실패했습니다` | `DATABASE_URL` 비밀번호와 DB의 `ochi_app` 비밀번호가 같은지 (`ALTER USER ochi_app WITH PASSWORD '...'` 로 재설정) |
| `데이터베이스 접근 권한 없음` | 1번의 `GRANT CREATE ON DATABASE ...` 실행 여부 |
| `api.ochi.trade` 접속 불가 | `pm2 status` 에서 ochi-api가 online인지, 서비스 앱에서 Cloudflared 서비스가 실행 중인지, Zero Trust 터널 상태가 HEALTHY인지 |
| 관리자 로그인 후 바로 로그인 화면으로 돌아감 (로컬) | 루트 `.env` 의 `VITE_API_BASE_URL` 이 `http://localhost:4000` 인지, 브라우저 주소가 `localhost:5164` 인지 (`127.0.0.1` 섞어 쓰면 쿠키가 전달되지 않음) |
| 홈페이지에서 CORS 오류 | `CORS_ORIGINS` 에 실제 홈페이지 주소가 있는지 (끝에 `/` 없이), 수정 후 `pm2 restart ochi-api` |
| 업로드 실패 | 파일당 20MB, 한 번에 10개, JPG·PNG·WEBP·GIF·PDF만 가능 |
| pm2 명령 시 `connect EPERM \\.\pipe\rpc.sock` | 이 PC의 pm2 데몬은 **관리자 권한**으로 떠 있음. pm2 명령은 항상 관리자 PowerShell에서 실행 |
| `/admin`, `/notice` 등 직접 접속 시 404 | Render → Redirects/Rewrites에 `/*` → `/index.html` (Rewrite) 규칙 |
