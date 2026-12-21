-- 오치상사 API 초기 스키마
-- 공지·제작 사례·파일·문의·관리자 세션

-- 업로드 파일 (이미지·PDF). 실제 파일은 UPLOAD_DIR/stored_path 에 저장
CREATE TABLE files (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  original_name text        NOT NULL,
  stored_path   text        NOT NULL UNIQUE,          -- UPLOAD_DIR 기준 상대 경로 (YYYY/MM/<uuid>.<ext>)
  mime_type     text        NOT NULL,
  size_bytes    bigint      NOT NULL CHECK (size_bytes >= 0),
  kind          text        NOT NULL CHECK (kind IN ('image', 'document')),
  sha256        char(64)    NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX files_sha256_idx ON files (sha256);

-- 공지사항·팝업 (기존 notices.json 구조 그대로)
CREATE TABLE notices (
  id                       text        PRIMARY KEY,   -- 예: 2026-007 (팝업 '다시 보지 않기' 저장 키)
  category                 text        NOT NULL CHECK (category IN ('NOTICE', 'MATERIAL', 'SOURCING', 'IT')),
  title                    text        NOT NULL CHECK (length(title) > 0),
  author                   text        NOT NULL DEFAULT '오치상사',
  notice_date              date        NOT NULL,
  content                  text        NOT NULL DEFAULT '',
  visible                  boolean     NOT NULL DEFAULT true,
  pinned                   boolean     NOT NULL DEFAULT false,
  link_url                 text,
  link_label               text,
  popup_enabled            boolean     NOT NULL DEFAULT false,
  popup_start              date,
  popup_end                date,
  popup_priority           integer     NOT NULL DEFAULT 100,
  popup_allow_hide_today   boolean     NOT NULL DEFAULT true,
  popup_allow_hide_forever boolean     NOT NULL DEFAULT true,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  deleted_at               timestamptz,               -- 삭제 시 바로 지우지 않고 표시만
  CONSTRAINT notices_link_pair CHECK ((link_url IS NULL) = (link_label IS NULL)),
  CONSTRAINT notices_popup_period CHECK (
    NOT popup_enabled OR (popup_start IS NOT NULL AND popup_end IS NOT NULL AND popup_start <= popup_end)
  )
);
CREATE INDEX notices_list_idx ON notices (pinned DESC, notice_date DESC) WHERE deleted_at IS NULL;

-- 공지 첨부 (이미지 갤러리·PDF 목록)
CREATE TABLE notice_attachments (
  notice_id  text    NOT NULL REFERENCES notices (id) ON DELETE CASCADE,
  file_id    uuid    NOT NULL REFERENCES files (id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (notice_id, file_id)
);

-- 제작 사례 (기존 portfolio.json 구조)
CREATE TABLE portfolio_items (
  id            text        PRIMARY KEY,               -- 예: gamdori-world (상세 주소 /portfolio/{id})
  category      text        NOT NULL CHECK (category IN ('APP', 'WEB', 'TOOL', 'PROJECT')),
  title         text        NOT NULL CHECK (length(title) > 0),
  subtitle      text        NOT NULL DEFAULT '',
  period        text        NOT NULL DEFAULT '',
  summary       text        NOT NULL DEFAULT '',
  features      text[]      NOT NULL DEFAULT '{}',
  tags          text[]      NOT NULL DEFAULT '{}',
  links         jsonb       NOT NULL DEFAULT '[]',     -- [{ "type": "web", "url": "...", "label": "..." }]
  image_file_id uuid        REFERENCES files (id) ON DELETE SET NULL,
  logo_file_id  uuid        REFERENCES files (id) ON DELETE SET NULL,
  visible       boolean     NOT NULL DEFAULT true,
  sort_order    integer     NOT NULL DEFAULT 0,        -- 작을수록 앞
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  CONSTRAINT portfolio_links_array CHECK (jsonb_typeof(links) = 'array')
);
CREATE INDEX portfolio_list_idx ON portfolio_items (sort_order) WHERE deleted_at IS NULL;

-- 문의·견적 (접수일로부터 INQUIRY_RETENTION_YEARS 년 후 일괄 파기)
CREATE TABLE inquiries (
  id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  division   text        NOT NULL CHECK (division IN ('MATERIAL', 'SOURCING', 'IT')),
  company    text        NOT NULL DEFAULT '',
  name       text        NOT NULL,
  email      text        NOT NULL,
  phone      text        NOT NULL DEFAULT '',
  details    jsonb       NOT NULL DEFAULT '{}',        -- 사업부별 상세 항목 { "label": "value" }
  content    text        NOT NULL,
  status     text        NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'CHECKED', 'ANSWERED', 'HOLD')),
  memo       text        NOT NULL DEFAULT '',          -- 관리자 내부 메모
  email_sent boolean,                                  -- EmailJS 발송 결과 (홈페이지가 알려줌, 모르면 NULL)
  client_ip  text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inquiries_created_idx ON inquiries (created_at DESC);
CREATE INDEX inquiries_status_idx ON inquiries (status);

-- 관리자 로그인 세션 (토큰 원문은 저장하지 않고 SHA-256 해시만)
CREATE TABLE sessions (
  token_hash   char(64)    PRIMARY KEY,
  username     text        NOT NULL,
  password_tag char(16)    NOT NULL,                  -- .env 비밀번호가 바뀌면 기존 세션 무효화용
  client_ip    text,
  user_agent   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL
);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);
