-- 보안·감사 로그: 관리자 로그인 시도, 차단된 요청, 관리자 작업 기록
-- AUDIT_LOG_KEEP_DAYS(기본 365일) 지나면 자동 삭제
CREATE TABLE audit_logs (
  id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  event      text        NOT NULL,                -- 예: LOGIN_FAILED, INQUIRY_VIEW, NOTICE_UPDATE
  outcome    text        NOT NULL DEFAULT 'INFO' CHECK (outcome IN ('INFO', 'WARN', 'BLOCK')),
  username   text,                                -- 관리자 아이디 또는 로그인 시 입력한 아이디
  ip         text,
  country    text,                                -- Cloudflare CF-IPCountry
  method     text,
  path       text,
  status     integer,
  target     text,                                -- 대상 id (공지 번호, 문의 번호 등)
  detail     jsonb       NOT NULL DEFAULT '{}',
  user_agent text
);
CREATE INDEX audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_event_idx ON audit_logs (event, created_at DESC);
CREATE INDEX audit_logs_ip_idx ON audit_logs (ip, created_at DESC);
