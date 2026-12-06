(() => {
  const configReady = window.TODOMATE_SUPABASE_URL && window.TODOMATE_SUPABASE_ANON_KEY;
  const client = configReady && window.supabase
    ? window.supabase.createClient(window.TODOMATE_SUPABASE_URL, window.TODOMATE_SUPABASE_ANON_KEY)
    : null;
  let user = null, myProfile = null, selectedFriend = null, friendDate = null, cloudTimer = 0, searchTimer = 0;
  let profilePending = false;
  let relations = { friends: new Set(), outgoing: new Set(), incoming: new Map() };

  const action = document.createElement('button');
  action.className = 'friend-action'; action.type = 'button'; action.textContent = '로그인';
  // 로그인 후에는 이름 버튼이 계정 메뉴(친구 / 프로필 / 로그아웃)를 연다
  const menu = document.createElement('div');
  menu.className = 'account-menu'; menu.hidden = true; menu.setAttribute('role', 'menu');
  const closeMenu = () => { menu.hidden = true; action.setAttribute('aria-expanded', 'false'); };
  const openMenu = () => {
    menu.innerHTML = `<div class="account-head"><b>${esc(myProfile?.display_name || usernameOf(user) || '나')}</b><small>${esc(myProfile?.friend_code ? '친구 코드 ' + myProfile.friend_code : usernameOf(user) || '')}</small></div>
      <button type="button" role="menuitem" data-act="friends">친구</button>
      <button type="button" role="menuitem" data-act="profile">프로필 수정</button>
      <button type="button" role="menuitem" data-act="logout" class="danger">로그아웃</button>`;
    menu.hidden = false; action.setAttribute('aria-expanded', 'true');
  };
  menu.onclick = (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (!act) return;
    closeMenu();
    if (act === 'friends') showTab('friends');
    else if (act === 'profile') document.querySelector('#meProfile')?.click();
    else signOut();
  };
  action.setAttribute('aria-haspopup', 'menu'); action.setAttribute('aria-expanded', 'false');
  action.onclick = (e) => {
    e.stopPropagation();
    if (!client) return toast('친구 기능을 쓰려면 Supabase 설정이 필요해요.');
    if (!user) return authDialog('login');
    menu.hidden ? openMenu() : closeMenu();
  };
  document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  const topright = document.querySelector('.topright');
  if (topright) { topright.style.position = 'relative'; topright.prepend(action); topright.append(menu); }
  const nav = document.querySelector('.tabs');
  if (nav) nav.insertAdjacentHTML('beforeend', '<button data-tab="friends">친구</button><button data-tab="crew">크루</button>');
  const crewPage = createCrewPage(client, () => authDialog('login'));

  // 이메일 인증 없이 쓰기 위해 아이디를 가상 이메일로 바꿔 Supabase Auth에 전달한다
  const AUTH_DOMAIN = '@myapp.local';
  const normName = (n) => n.normalize('NFC').trim().replace(/s+/g, ' ').toLowerCase();
  async function nameToEmail(name) {
    const bytes = new TextEncoder().encode(normName(name));
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return 'u' + [...new Uint8Array(hash)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('') + AUTH_DOMAIN;
  }
  const legacyEmail = (name) => (name.includes('@') ? name : /^[a-z0-9_]{3,20}$/.test(normName(name)) ? normName(name) + AUTH_DOMAIN : null); // 이전 방식(아이디/이메일) 계정
  const usernameOf = (u) => (u?.email || '').replace(AUTH_DOMAIN, '').replace(/^u[0-9a-f]{32}$/, '');
  const newCode = () => 'MATE-' + crypto.randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
  const closeModal = () => $('#modalbg').classList.remove('open');

  function savePlan() {
    if (!client || !user) return;
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(async () => {
      const data = { tasks: db.tasks, goals: db.goals, routines: db.routines };
      const { error } = await client.from('plans').upsert({ user_id: user.id, data, updated_at: new Date().toISOString() });
      if (error) console.error('Plan sync failed', error);
    }, 500);
  }
  const localSave = save;
  save = function () { const ok = localSave(); if (ok) savePlan(); return ok; };

  // ---------- 로그인 / 회원가입 ----------
  function authMessage(error) {
    const m = (error?.message || '').toLowerCase();
    if (m.includes('invalid login credentials')) return '이름 또는 비밀번호가 올바르지 않아요.';
    if (m.includes('already registered') || m.includes('already been registered')) return '이미 사용 중인 이름이에요. 다른 이름을 써 주세요.';
    if (m.includes('email not confirmed')) return '이메일 확인 설정이 켜져 있어요. Supabase에서 Confirm email을 꺼 주세요.';
    if (m.includes('password should be') || m.includes('weak')) return '비밀번호가 너무 약해요. 6자 이상으로 입력해 주세요.';
    if (m.includes('invalid') && m.includes('email')) return '가입할 수 없어요. 이름을 바꿔서 다시 시도해 주세요.';
    if (m.includes('rate limit') || m.includes('too many')) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
    if (m.includes('failed to fetch') || m.includes('network')) return '네트워크 연결을 확인해 주세요.';
    return error?.message || '문제가 생겼어요. 다시 시도해 주세요.';
  }
  const field = (id, label, type, auto, extra = '') =>
    `<label class="auth-field" for="${id}"><span>${label}</span><input id="${id}" type="${type}" autocomplete="${auto}" ${extra} required></label>`;

  function authDialog(mode = 'login', notice = '') {
    const signup = mode === 'signup';
    $('#modal').innerHTML = `<div class="auth">
      <button type="button" class="auth-close" id="authClose" aria-label="닫기">×</button>
      <img class="auth-logo" src="./logo.svg" alt="" width="48" height="48">
      <h3>${signup ? '회원가입' : '로그인'}</h3>
      <p class="auth-sub">${signup ? '가입하고 친구와 할 일을 함께 나눠 보세요.' : '다시 만나서 반가워요!'}</p>
      ${notice ? `<p class="auth-notice">${esc(notice)}</p>` : ''}
      <form id="authForm" novalidate>
        ${field('authUser', '이름', 'text', 'username', `maxlength="20" spellcheck="false" placeholder="${signup ? '친구들이 검색할 이름 (2~20자)' : '가입한 이름'}"`)}
        <label class="auth-field" for="authPassword"><span>비밀번호</span><div class="auth-pw"><input id="authPassword" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="6" placeholder="${signup ? '6자 이상' : '비밀번호'}" required><button type="button" class="auth-eye" id="authEye" aria-label="비밀번호 보기">보기</button></div></label>
        ${signup ? field('authPassword2', '비밀번호 확인', 'password', 'new-password', 'minlength="6" placeholder="한 번 더 입력"') : ''}
        <p class="auth-error" id="authError" role="alert"></p>
        <button class="auth-submit" type="submit">${signup ? '가입하기' : '로그인'}</button>
      </form>
      <p class="auth-switch">${signup ? '이미 계정이 있나요?' : '아직 계정이 없나요?'} <button type="button" id="authSwitch">${signup ? '로그인' : '회원가입'}</button></p>
    </div>`;
    $('#modalbg').classList.add('open');
    const form = $('#authForm'), err = $('#authError'), submit = form.querySelector('.auth-submit');
    $('#authUser').focus();
    $('#authClose').onclick = closeModal;
    $('#authSwitch').onclick = () => authDialog(signup ? 'login' : 'signup');
    $('#authEye').onclick = () => {
      const pw = $('#authPassword'), show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      $('#authEye').textContent = show ? '숨기기' : '보기';
      if ($('#authPassword2')) $('#authPassword2').type = pw.type;
    };
    form.oninput = () => { err.textContent = ''; };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const name = $('#authUser').value.trim().replace(/s+/g, ' '), password = $('#authPassword').value;
      const fail = (msg, el) => { err.textContent = msg; el?.focus(); };
      if (!name) return fail('이름을 입력해 주세요.', $('#authUser'));
      if (signup && (name.length < 2 || name.length > 20 || name.includes('@'))) return fail('이름은 2~20자로 입력해 주세요. (@는 사용할 수 없어요)', $('#authUser'));
      if (password.length < 6) return fail('비밀번호는 6자 이상이어야 해요.', $('#authPassword'));
      if (signup && password !== $('#authPassword2').value) return fail('비밀번호가 서로 달라요.', $('#authPassword2'));
      if (!window.crypto?.subtle) return fail('보안 연결(https)에서만 사용할 수 있어요.');
      submit.disabled = true; submit.textContent = signup ? '가입하는 중…' : '로그인 중…';
      const email = await nameToEmail(name);
      let { data, error } = signup
        ? await client.auth.signUp({ email, password, options: { data: { display_name: name, friend_code: newCode() } } })
        : await client.auth.signInWithPassword({ email, password });
      // 이전 방식(아이디/이메일)으로 만든 계정이면 그 방식으로 한 번 더 시도한다
      if (!signup && error && legacyEmail(name)) ({ data, error } = await client.auth.signInWithPassword({ email: legacyEmail(name), password }));
      // 가입 직후 세션이 없으면(이메일 확인 설정이 켜진 경우) 바로 로그인을 시도한다
      if (signup && !error && !data.session) {
        if (!data.user?.identities?.length) error = { message: 'already registered' };
        else ({ data, error } = await client.auth.signInWithPassword({ email, password }));
      }
      submit.disabled = false; submit.textContent = signup ? '가입하기' : '로그인';
      if (error) return fail(authMessage(error));
      closeModal();
      toast(signup ? `${name}님, 가입을 환영해요!` : '로그인했어요.');
    };
  }

  // ---------- 세션 ----------
  async function ensureProfile() {
    const meta = user.user_metadata || {};
    let { data: profile } = await client.from('profiles').select('id,display_name,friend_code').eq('id', user.id).maybeSingle();
    if (!profile) {
      const { data, error } = await client.from('profiles')
        .upsert({ id: user.id, display_name: meta.display_name || usernameOf(user), friend_code: meta.friend_code || newCode() })
        .select().single();
      if (error) { toast('프로필 저장에 실패했어요. Supabase SQL 설정을 확인해 주세요.'); console.error(error); return null; }
      profile = data;
    }
    return profile;
  }
  async function startSession(session) {
    const previousId = user?.id;
    user = session?.user || null;
    profilePending = Boolean(user);
    if (previousId !== user?.id) {
      myProfile = null;
      clearTimeout(cloudTimer);
      if (tab === 'crew') crewPage.show(user, null, profilePending);
    }
    if (!user) { action.textContent = '로그인'; return; }
    const accountId = user.id;
    action.textContent = user.user_metadata?.display_name || usernameOf(user);
    const profile = await ensureProfile();
    if (user?.id !== accountId) return;
    myProfile = profile;
    profilePending = false;
    if (myProfile) action.textContent = myProfile.display_name;
    if (tab === 'crew') crewPage.show(user, myProfile, profilePending);
    const { data, error } = await client.from('plans').select('data').eq('user_id', accountId).maybeSingle();
    if (user?.id !== accountId) return;
    if (error) { console.error(error); toast('계획 동기화 설정을 확인해 주세요.'); return; }
    if (data?.data) { db.tasks = data.data.tasks || {}; db.goals = data.data.goals || db.goals; upgradeColors(db.goals); db.routines = data.data.routines || []; localSave(); renderAll(); }
    else savePlan();
    if (tab === 'friends') friendsPage();
  }
  async function signOut() {
    await client.auth.signOut();
    clearTimeout(cloudTimer);
    user = null; myProfile = null; action.textContent = '로그인'; closeMenu();
    toast('로그아웃했어요.'); showTab('tasks');
  }

  // ---------- 친구 ----------
  const avatar = (name) => `<span class="friend-avatar" aria-hidden="true">${esc((name || '?').trim().slice(0, 1).toUpperCase())}</span>`;
  const tag = (p) => `<small class="friend-tag">#${esc((p.friend_code || '').slice(-4))}</small>`;

  async function loadRelations() {
    const [{ data: incoming }, { data: outgoing }, { data: links }] = await Promise.all([
      client.from('friend_requests').select('id,requester_id').eq('receiver_id', user.id).eq('status', 'pending'),
      client.from('friend_requests').select('id,receiver_id').eq('requester_id', user.id).eq('status', 'pending'),
      client.from('friendships').select('friend_id').eq('user_id', user.id),
    ]);
    relations = {
      friends: new Set((links || []).map((x) => x.friend_id)),
      outgoing: new Set((outgoing || []).map((x) => x.receiver_id)),
      incoming: new Map((incoming || []).map((x) => [x.requester_id, x.id])),
    };
    const ids = [...new Set([...relations.friends, ...relations.outgoing, ...relations.incoming.keys()])];
    const { data: profiles } = ids.length ? await client.from('profiles').select('id,display_name,friend_code').in('id', ids) : { data: [] };
    return new Map((profiles || []).map((p) => [p.id, p]));
  }

  function relationButton(id) {
    if (relations.friends.has(id)) return '<button class="friend-btn ghost" disabled>친구</button>';
    if (relations.incoming.has(id)) return `<button class="friend-btn" data-accept="${relations.incoming.get(id)}">수락</button>`;
    if (relations.outgoing.has(id)) return '<button class="friend-btn ghost" disabled>요청됨</button>';
    return `<button class="friend-btn" data-request="${id}">친구 추가</button>`;
  }
  function bindRelationButtons(root) {
    root.querySelectorAll('[data-request]').forEach((b) => (b.onclick = () => sendRequest(b.dataset.request, b)));
    root.querySelectorAll('[data-accept]').forEach((b) => (b.onclick = () => respond(b.dataset.accept, 'accepted', b)));
    root.querySelectorAll('[data-decline]').forEach((b) => (b.onclick = () => respond(b.dataset.decline, 'declined', b)));
  }
  async function sendRequest(id, button) {
    button.disabled = true;
    // 상대가 먼저 보낸 요청이 있으면 새로 보내지 않고 수락한다
    if (relations.incoming.has(id)) return respond(relations.incoming.get(id), 'accepted', button);
    const { error } = await client.from('friend_requests').insert({ requester_id: user.id, receiver_id: id });
    if (error && error.code !== '23505') { button.disabled = false; return toast('요청을 보내지 못했어요.'); }
    toast('친구 요청을 보냈어요.');
    friendsPage();
  }
  async function respond(requestId, status, button) {
    button.disabled = true;
    const { error } = await client.from('friend_requests').update({ status }).eq('id', requestId);
    if (error) { button.disabled = false; return toast('요청을 처리하지 못했어요.'); }
    toast(status === 'accepted' ? '이제 친구예요!' : '요청을 거절했어요.');
    friendsPage();
  }

  async function searchPeople(q) {
    const box = $('#friendResults');
    if (!box) return;
    q = q.trim();
    if (!q) { box.innerHTML = ''; return; }
    box.innerHTML = '<p class="friend-muted">찾는 중…</p>';
    let query = client.from('profiles').select('id,display_name,friend_code').neq('id', user.id).limit(10);
    query = /^MATE-/i.test(q)
      ? query.eq('friend_code', q.toUpperCase())
      : query.ilike('display_name', `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`).order('display_name');
    const { data, error } = await query;
    if ($('#friendSearch')?.value.trim() !== q) return; // 더 최근 검색이 진행 중
    if (error) { box.innerHTML = '<p class="friend-muted">검색하지 못했어요.</p>'; console.error(error); return; }
    box.innerHTML = data.length
      ? data.map((p) => `<div class="friend-row">${avatar(p.display_name)}<span class="friend-name">${esc(p.display_name)} ${tag(p)}</span>${relationButton(p.id)}</div>`).join('')
      : `<p class="friend-muted">'${esc(q)}' 이름의 사용자를 찾지 못했어요.</p>`;
    bindRelationButtons(box);
  }

  async function friendsPage() {
    $('#dateTitle').textContent = '친구와 함께';
    $('#dateSub').textContent = '친구의 하루를 함께 확인해요';
    if (!client) { $('#content').innerHTML = '<div class="empty"><span>♧</span><b>친구 계획 공유 설정이 필요해요.</b><br>supabase-config.js와 supabase.sql을 설정한 뒤 배포해 주세요.</div>'; return; }
    if (!user) {
      $('#content').innerHTML = '<div class="empty"><span>♧</span><b>로그인하고 친구와 계획을 공유해 보세요.</b><div class="friend-cta"><button class="friend-btn" id="friendLogin">로그인</button><button class="friend-btn ghost" id="friendSignup">회원가입</button></div></div>';
      $('#friendLogin').onclick = () => authDialog('login');
      $('#friendSignup').onclick = () => authDialog('signup');
      return;
    }
    const keep = $('#friendSearch')?.value || '';
    $('#content').innerHTML = `<div class="friend-layout"><section class="friend-box">
      <div class="friend-me">${avatar(myProfile?.display_name)}<div><b>${esc(myProfile?.display_name || '나')}</b><small>${esc(usernameOf(user) || '')}</small></div></div>
      <h3>친구 찾기</h3>
      <input id="friendSearch" class="friend-search" type="search" maxlength="30" placeholder="이름 또는 친구 코드로 검색" aria-label="친구 찾기" autocomplete="off" value="${esc(keep)}">
      <div id="friendResults"></div>
      <div id="friendPending"></div>
      <h3>친구 목록</h3><div id="friendList"><p class="friend-muted">불러오는 중…</p></div>
      <p class="friend-muted friend-code-line">내 친구 코드 <b class="friend-code">${esc(myProfile?.friend_code || '')}</b></p>
    </section><section id="friendPlan" class="friend-box"><p class="friend-muted">친구를 선택하면 계획이 보여요.</p></section></div>`;
    $('#friendSearch').oninput = (e) => { clearTimeout(searchTimer); searchTimer = setTimeout(() => searchPeople(e.target.value), 300); };
    const map = await loadRelations();
    if (tab !== 'friends' || !$('#friendList')) return;
    const incoming = [...relations.incoming.entries()];
    $('#friendPending').innerHTML = incoming.length
      ? '<h3>받은 요청</h3>' + incoming.map(([uid, rid]) => `<div class="friend-row">${avatar(map.get(uid)?.display_name)}<span class="friend-name">${esc(map.get(uid)?.display_name || '친구')}</span><button class="friend-btn" data-accept="${rid}">수락</button><button class="friend-btn ghost" data-decline="${rid}">거절</button></div>`).join('')
      : '';
    const pendingOut = [...relations.outgoing].map((uid) => `<div class="friend-row">${avatar(map.get(uid)?.display_name)}<span class="friend-name">${esc(map.get(uid)?.display_name || '친구')}</span><span class="friend-muted">수락 대기 중</span></div>`).join('');
    $('#friendList').innerHTML = ([...relations.friends].map((id) => `<div class="friend-row ${selectedFriend === id ? 'selected' : ''}">${avatar(map.get(id)?.display_name)}<span class="friend-name">${esc(map.get(id)?.display_name || '친구')}</span><button class="friend-btn" data-friend="${id}">계획 보기</button></div>`).join('') + pendingOut)
      || '<p class="friend-muted">아직 친구가 없어요. 위에서 이름으로 찾아 보세요.</p>';
    bindRelationButtons($('#friendPending'));
    $('#friendList').querySelectorAll('[data-friend]').forEach((b) => (b.onclick = () => showFriendPlan(b.dataset.friend, map.get(b.dataset.friend))));
    if (keep) searchPeople(keep);
    if (selectedFriend && map.has(selectedFriend)) showFriendPlan(selectedFriend, map.get(selectedFriend));
  }

  async function showFriendPlan(id, profile) {
    selectedFriend = id;
    document.querySelectorAll('#friendList .friend-row').forEach((r) => r.classList.toggle('selected', !!r.querySelector(`[data-friend="${id}"]`)));
    const box = $('#friendPlan'); box.innerHTML = '<p class="friend-muted">계획을 불러오는 중…</p>';
    const { data, error } = await client.from('plans').select('data,updated_at').eq('user_id', id).maybeSingle();
    if (error) { box.innerHTML = '<p class="friend-muted">계획을 읽지 못했어요.</p>'; return; }
    const plan = data?.data || { tasks: {}, goals: [], routines: [] };
    const date = friendDate || key(chosen);
    const active = (plan.tasks?.[date] || []).filter((t) => !t.skipped);
    const goalOf = (t) => (plan.goals || []).find((g) => String(g.id) === String(t.goal));
    box.innerHTML = `<div class="friend-plan-head"><h3>${esc(profile?.display_name || '친구')}님의 계획</h3><input type="date" id="friendPlanDate" value="${date}" aria-label="날짜"></div>
      <div class="friend-plan" id="friendPlanTasks">${active.length ? active.map((t) => {
        const g = goalOf(t), c = g?.color || '#98a49b';
        const petals = t.done ? `--p1:${c};--p2:${c};--p3:${c};--p4:${c}` : '';
        return `<article class="friend-task ${t.done ? 'done' : ''}"><span class="clover ${t.done ? 'on' : ''}" style="${petals}" aria-label="${t.done ? '완료' : '미완료'}">${t.done ? '✓' : ''}</span><span class="tasktitle">${esc(t.text)}</span><small style="color:${c}">${esc(g?.name || '')}</small></article>`;
      }).join('') : '<p class="friend-muted">이 날 등록된 할 일이 없어요.</p>'}</div>
      <p class="friend-muted">일기 등 개인 기록은 공유되지 않아요.</p>`;
    $('#friendPlanDate').onchange = () => { friendDate = $('#friendPlanDate').value; showFriendPlan(id, profile); };
  }

  if (client) {
    client.auth.getSession().then(({ data }) => startSession(data.session));
    client.auth.onAuthStateChange((_event, session) => { if (session?.user?.id !== user?.id) setTimeout(() => startSession(session), 0); });
  }
  const oldShowTab = showTab;
  showTab = function (t) {
    if (t !== 'crew') crewPage.close();
    if (t === 'crew') {
      tab = t;
      document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
      $('#dateTitle').textContent = '크루';
      $('#dateSub').textContent = '';
      crewPage.show(user, myProfile, profilePending);
      return;
    }
    if (t === 'friends') {
      tab = t;
      document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
      friendsPage();
      return;
    }
    oldShowTab(t);
  };
  nav?.querySelectorAll('[data-tab="friends"], [data-tab="crew"]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.tab === 'crew' && tab === 'crew') {
        crewPage.goHome();
        return;
      }
      showTab(button.dataset.tab);
    });
  });
})();
