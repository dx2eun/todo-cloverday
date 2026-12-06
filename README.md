# 클로버데이

Vercel에 배포하는 정적 클로버데이 앱입니다. 친구 기능은 Supabase Auth와 Database를 사용합니다. 로그인하지 않아도 기존 개인 계획은 브라우저에 저장됩니다.

## Vercel 배포

1. 이 폴더를 GitHub 저장소에 올리고 Vercel에서 Import합니다.
2. Framework Preset은 **Other**, Build Command와 Output Directory는 비워 둡니다.
3. 아래 Supabase 연결 설정을 마친 뒤 배포합니다.

## 친구 기능 설정 (최초 1회)

1. Supabase 프로젝트를 만들고 **SQL Editor**에서 `supabase.sql`, `crews.sql`, `crew-management.sql`, `crew-search.sql`, `crew-public-default.sql`을 순서대로 실행합니다.
2. Supabase의 **Project Settings → API**에서 Project URL과 `anon` 또는 publishable key를 복사합니다.
3. `supabase-config.js`의 `TODOMATE_SUPABASE_URL`, `TODOMATE_SUPABASE_ANON_KEY` 값에 붙여 넣습니다. 브라우저에 공개되는 키는 anon/publishable key만 사용하고 `service_role` 키는 절대 넣지 마세요.
4. Supabase **Authentication → URL Configuration**의 Site URL에 배포한 Vercel 주소를 등록합니다. 이메일 인증을 쓸 경우 Redirect URLs에도 해당 주소를 추가합니다.
5. 변경 내용을 커밋하고 Vercel에 재배포합니다.

가입한 사용자는 친구 코드를 공유해 요청을 보내고, 받은 요청을 수락하면 서로의 할 일 계획을 볼 수 있습니다. 일기 등 개인 기록은 공유되지 않습니다. 계정이 없는 상태에서 만든 기존 계획은 로그인 후 개인 계정에 처음 동기화됩니다.

앱 데이터는 기본적으로 브라우저 `localStorage`에도 남습니다. 로그인한 계정은 할 일·목표·반복 계획을 Supabase에 동기화합니다.

## 크루

기존 Supabase 프로젝트에서는 적용하지 않은 크루 SQL 파일부터 위 순서대로 실행하고 앱을 재배포합니다. `crew-public-default.sql`은 새로 만드는 크루의 기본값만 변경합니다.

- **크루 → 내 크루**에서 새 크루를 만들거나 이미 참여한 크루를 엽니다. 상세 화면에서 **채팅**, **공유 투두**, **관리**를 각각 열 수 있습니다.
- **크루 찾기**에서는 이미 가입한 크루와 공개 크루를 띄어쓰기와 관계없이 이름으로 찾을 수 있습니다. 새 크루는 기본 공개이며, 로그인한 사용자가 이름으로 찾아 참여할 수 있습니다. 크루장은 **관리 → 공개 참여**에서 설정을 바꿀 수 있습니다.
- 크루장은 **관리**에서 크루를 삭제할 수 있습니다. 크루의 채팅과 공유 설정이 함께 삭제되며 개인 투두는 유지됩니다.
- 각 멤버는 날짜를 골라 **내 투두 공유하기**를 누릅니다. 그 날짜의 투두 제목과 완료 상태가 크루 멤버에게 표시되며, 개인 투두를 수정하면 공유 목록에도 반영됩니다. 날짜별로 공유를 끌 수 있습니다.
- 크루 멤버만 채팅을 읽고 보낼 수 있습니다. 채팅은 최근 60개 메시지를 표시하고 크루 화면을 보는 동안 약 1초마다 갱신합니다.
