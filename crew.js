function createCrewPage(client, openLogin) {
  let accountId = null;
  let ready = false;
  let pending = false;
  let root = null;
  let stopPolling = () => {};
  let loadVersion = 0;

  function close() {
    stopPolling();
    root = null;
  }

  function show(user, profile, profilePending) {
    const nextAccountId = user?.id ?? null;
    if (root?.isConnected && accountId === nextAccountId && ready === Boolean(profile) && pending === profilePending) return;
    close();
    accountId = nextAccountId;
    ready = Boolean(profile);
    pending = profilePending;
    $('#content').innerHTML = '<div class="crew-layout" id="crewPage"></div>';
    root = $('#crewPage');
    if (!client) {
      root.innerHTML = '<div class="crew-panel crew-empty">크루를 사용하려면 Supabase 설정이 필요해요.</div>';
      return;
    }
    if (!user) {
      root.innerHTML = '<div class="crew-panel crew-empty crew-login"><h2>로그인하고 크루에 참여하세요</h2><button type="button" class="crew-button primary">로그인</button></div>';
      root.querySelector('button').onclick = openLogin;
      return;
    }
    if (!ready) {
      root.innerHTML = pending
        ? '<div class="crew-panel crew-empty">계정 정보를 확인하는 중이에요.</div>'
        : '<div class="crew-panel crew-empty">계정 정보를 불러오지 못했어요. 페이지를 새로고침해 주세요.</div>';
      return;
    }

    const page = root;
    page.innerHTML = `<nav class="crew-navigation" aria-label="크루 메뉴">
      <button class="crew-button" type="button" data-route="home" aria-current="page">내 크루</button>
      <button class="crew-button" type="button" data-route="find">크루 찾기</button>
    </nav>
    <section class="crew-page" data-view="home">
      <div class="crew-page-heading">
        <h2>내 크루</h2>
        <button type="button" class="crew-button primary" data-form="create" aria-expanded="false" aria-controls="crewCreate">＋ 새 크루</button>
      </div>
      <form class="crew-form" id="crewCreate" data-rpc="create_crew" hidden>
        <label for="crewName">새 크루 이름</label>
        <input id="crewName" name="value" maxlength="40" required autocomplete="off" aria-describedby="crewCreateVisibility">
        <button class="crew-button primary" type="submit">만들기</button>
        <p class="crew-form-note crew-muted" id="crewCreateVisibility">공개 크루는 로그인한 사용자가 이름으로 찾아 참여할 수 있어요. 공개 여부는 만든 뒤 관리에서 바꿀 수 있어요.</p>
        <p class="crew-status" role="status"></p>
      </form>
      <div class="crew-card-grid" data-crew-list><p class="crew-muted">크루 불러오는 중…</p></div>
    </section>
    <section class="crew-page" data-view="find" hidden>
      <div class="crew-page-heading"><h2>크루 찾기</h2></div>
      <form class="crew-form" id="crewSearch">
        <label for="crewSearchName">공개 크루 검색</label>
        <input id="crewSearchName" name="value" type="search" maxlength="40" placeholder="크루 이름" required autocomplete="off">
        <button class="crew-button primary" type="submit">검색</button>
        <p class="crew-status" role="status"></p>
      </form>
      <div class="crew-card-grid" data-crew-results></div>
      <details class="crew-code-entry">
        <summary>초대 코드로 참여</summary>
        <form class="crew-form" id="crewJoin" data-rpc="join_crew">
          <label for="crewCode">초대 코드</label>
          <input id="crewCode" name="value" maxlength="32" required autocomplete="off" spellcheck="false">
          <button class="crew-button primary" type="submit">참여하기</button>
          <p class="crew-status" role="status"></p>
        </form>
      </details>
    </section>
    <div class="crew-page" data-view="detail" data-crew-detail hidden></div>`;

    const create = page.querySelector('[data-form="create"]');
    const createForm = page.querySelector('#crewCreate');
    create.onclick = () => {
      createForm.hidden = !createForm.hidden;
      create.setAttribute('aria-expanded', String(!createForm.hidden));
      if (!createForm.hidden) createForm.elements.value.focus();
    };
    for (const route of page.querySelectorAll('[data-route]')) {
      route.onclick = () => {
        if (route.dataset.route === 'home') { goHome(page); return; }
        if (page.dataset.activeView === route.dataset.route) return;
        showView(page, route.dataset.route);
      };
    }
    for (const form of page.querySelectorAll('[data-rpc]')) {
      form.onsubmit = async (event) => {
        event.preventDefault();
        const input = form.elements.value;
        const value = input.value.trim();
        const status = form.querySelector('[role="status"]');
        const creating = form.dataset.rpc === 'create_crew';
        if (!value) { input.focus(); return; }
        if (!creating && !/^[a-f0-9]{32}$/i.test(value)) {
          status.textContent = '초대 코드 32자리를 확인해 주세요.';
          return;
        }
        const button = form.querySelector('button');
        if (button.disabled) return;
        button.disabled = true;
        status.textContent = '';
        const view = page.dataset.activeView;
        const args = creating ? { p_name: value } : { p_code: value };
        const { data, error } = await client.rpc(form.dataset.rpc, args);
        if (root !== page) return;
        button.disabled = false;
        if (error) {
          status.textContent = error.code === '22023' ? '유효한 초대 코드를 입력해 주세요.' : '요청을 처리하지 못했어요. 다시 시도해 주세요.';
          return;
        }
        form.reset();
        if (creating) {
          createForm.hidden = true;
          create.setAttribute('aria-expanded', 'false');
        }
        if (page.dataset.activeView === view) loadCrews(page, data);
      };
    }

    const search = page.querySelector('#crewSearch');
    const results = page.querySelector('[data-crew-results]');
    const searchStatus = search.querySelector('[role="status"]');
    const normalizeName = (name) => name.normalize('NFKC').replace(/\s+/gu, '').toLowerCase();
    let searchVersion = 0;
    search.oninput = () => {
      searchVersion++;
      results.replaceChildren();
      searchStatus.textContent = '';
    };
    search.onsubmit = async (event) => {
      event.preventDefault();
      const value = search.elements.value.value.trim();
      const normalized = normalizeName(value);
      if (!normalized) { search.elements.value.focus(); return; }
      const version = ++searchVersion;
      results.replaceChildren();
      searchStatus.textContent = '찾는 중…';
      const [membership, publicSearch] = await Promise.all([
        client.from('crews').select('id,name'),
        client.rpc('search_crews', { p_query: value }),
      ]);
      if (root !== page || version !== searchVersion) return;
      let publicResults = publicSearch.data || [];
      let publicError = publicSearch.error;
      if (!publicError && !publicResults.length && value.toLowerCase() !== normalized) {
        // Older databases match the stored name literally.
        const fallback = await client.rpc('search_crews', { p_query: normalized });
        publicResults = fallback.data || [];
        publicError = fallback.error;
      }
      if (root !== page || version !== searchVersion) return;
      const matches = new Map(publicResults.map((crew) => [crew.id, crew]));
      // The crews table is already restricted to current members by RLS.
      for (const crew of membership.data || []) {
        if (normalizeName(crew.name).includes(normalized)) matches.set(crew.id, { ...crew, is_member: true });
      }
      const crews = [...matches.values()].sort((a, b) => {
        const exactMatch = (crew) => Number(normalizeName(crew.name) === normalized);
        return exactMatch(b) - exactMatch(a) || a.name.localeCompare(b.name, 'ko');
      });
      if (publicError || membership.error) {
        searchStatus.textContent = crews.length
          ? '일부 검색 결과를 불러오지 못했어요.'
          : '검색하지 못했어요. 다시 시도해 주세요.';
      } else {
        searchStatus.textContent = crews.length
          ? ''
          : '일치하는 크루가 없어요. 아직 가입하지 않은 크루는 크루장이 공개 참여를 켠 경우에만 검색돼요.';
      }
      results.innerHTML = crews.map((crew) => crewCard(crew, crew.is_member ? '열기' : '참여')).join('');
      results.querySelectorAll('button').forEach((button, index) => {
        button.onclick = async () => {
          if (button.disabled) return;
          const crew = crews[index];
          if (crew.is_member) { loadCrews(page, crew.id); return; }
          button.disabled = true;
          searchStatus.textContent = '';
          const { error: joinError } = await client.rpc('join_public_crew', { p_crew_id: crew.id });
          if (root !== page || version !== searchVersion) return;
          button.disabled = false;
          if (joinError) {
            searchStatus.textContent = joinError.code === '22023' ? '이 크루는 지금 공개 참여를 받지 않아요.' : '참여하지 못했어요. 다시 시도해 주세요.';
            return;
          }
          crew.is_member = true;
          button.textContent = '열기';
          if (page.dataset.activeView === 'find') loadCrews(page, crew.id);
        };
      });
    };

    showView(page, 'home');
    loadCrews(page);
  }

  function goHome(page = root) {
    const homeButton = page?.querySelector('[data-route="home"]');
    if (!homeButton || page.dataset.activeView === 'home') return;
    showView(page, 'home');
    homeButton.focus();
    loadCrews(page);
  }

  function showView(page, view) {
    if (view !== 'detail') {
      stopPolling();
      page.querySelector('[data-crew-detail]').replaceChildren();
    }
    page.dataset.activeView = view;
    page.querySelector('.crew-navigation').hidden = view === 'detail';
    for (const section of page.querySelectorAll('[data-view]')) section.hidden = section.dataset.view !== view;
    for (const route of page.querySelectorAll('[data-route]')) {
      if (route.dataset.route === view) route.setAttribute('aria-current', 'page');
      else route.removeAttribute('aria-current');
    }
  }

  function crewCard(crew, action) {
    return `<article class="crew-panel crew-card">
      <span class="crew-avatar" aria-hidden="true">${esc(Array.from(crew.name.trim())[0] || 'C')}</span>
      <h3>${esc(crew.name)}</h3>
      <button type="button" class="crew-button" aria-label="${esc(crew.name)} ${action}">${action}</button>
    </article>`;
  }

  async function loadCrews(page, openId) {
    const version = ++loadVersion;
    const list = page.querySelector('[data-crew-list]');
    const detail = page.querySelector('[data-crew-detail]');
    const currentView = page.dataset.activeView;
    const { data, error } = await client.from('crews').select('id,name,owner_id').order('created_at');
    if (root !== page || version !== loadVersion) return;
    if (error) {
      if (page.dataset.activeView === 'find' && openId) {
        page.querySelector('#crewSearch [role="status"]').textContent = '크루를 열지 못했어요. 다시 시도해 주세요.';
      }
      list.innerHTML = '<p class="crew-muted">크루를 불러오지 못했어요.</p><button type="button" class="crew-button">다시 불러오기</button>';
      list.querySelector('button').onclick = () => loadCrews(page, openId);
      return;
    }
    list.innerHTML = data.map((crew) => crewCard(crew, '열기')).join('') ||
      '<section class="crew-panel crew-empty"><h3>아직 참여 중인 크루가 없어요</h3><p>새 크루를 만들거나 크루 찾기에서 참여해 보세요.</p></section>';
    const goToCrew = (crew) => {
      showView(page, 'detail');
      openCrew(detail, crew);
      detail.querySelector('h2').focus();
    };
    list.querySelectorAll('button').forEach((button, index) => {
      button.onclick = () => goToCrew(data[index]);
    });
    const active = openId && data.find((crew) => crew.id === openId);
    if (active && currentView === page.dataset.activeView) goToCrew(active);
  }

  function openCrew(detail, crew) {
    stopPolling();
    const page = root;
    const userId = accountId;
    const owner = crew.owner_id === userId;
    detail.innerHTML = `<header class="crew-room">
      <div class="crew-room-row">
        <div class="crew-room-name"><span class="crew-avatar" aria-hidden="true">${esc(Array.from(crew.name.trim())[0] || 'C')}</span><h2 tabindex="-1">${esc(crew.name)}</h2></div>
        <button class="crew-button" type="button" data-back>내 크루로</button>
      </div>
    </header>
    <nav class="crew-navigation crew-detail-navigation" aria-label="크루 상세 메뉴">
      <button class="crew-button" type="button" data-pane="chat" aria-current="page" aria-controls="crewChatPanel">채팅</button>
      <button class="crew-button" type="button" data-pane="tasks" aria-controls="crewTasksPanel">공유 투두</button>
      <button class="crew-button" type="button" data-pane="manage" aria-controls="crewManagePanel">관리</button>
    </nav>
    <div class="crew-workspace">
      <section class="crew-panel crew-chat-panel" id="crewChatPanel" data-panel="chat" aria-labelledby="crewChatHeading">
        <header class="crew-panel-heading"><h3 id="crewChatHeading">채팅</h3></header>
        <div class="crew-chat" role="log" aria-label="크루 채팅 메시지" tabindex="0"><p class="crew-muted">불러오는 중…</p></div>
        <form class="crew-chat-form">
          <input name="message" maxlength="1000" aria-label="메시지" placeholder="메시지 입력" autocomplete="off" required>
          <button class="crew-button primary" type="submit">보내기</button>
        </form>
        <p class="crew-status" data-chat-status role="status"></p>
      </section>
      <section class="crew-panel crew-tasks-panel" id="crewTasksPanel" data-panel="tasks" aria-labelledby="crewTaskHeading" hidden>
        <header class="crew-panel-heading">
          <h3 id="crewTaskHeading">공유 투두</h3>
          <input type="date" data-crew-date aria-label="공유 투두 날짜" value="${key(chosen)}">
        </header>
        <div class="crew-sharing">
          <div><strong>내 투두 공유</strong><p>선택한 날짜만 공유돼요.</p></div>
          <button class="crew-button" type="button" data-share aria-label="내 투두 공유" aria-pressed="false" disabled>꺼짐</button>
        </div>
        <p class="crew-status" data-share-status role="status"></p>
        <div class="crew-task-list" data-crew-tasks><p class="crew-muted">불러오는 중…</p></div>
      </section>
      <section class="crew-panel crew-manage-panel" id="crewManagePanel" data-panel="manage" aria-labelledby="crewManageHeading" hidden>
        <header class="crew-panel-heading"><h3 id="crewManageHeading">크루 관리</h3></header>
        <div class="crew-manage-body">
          ${owner ? `<div class="crew-setting">
            <div><h4>공개 참여</h4><p>로그인한 사용자가 이름으로 찾아 참여할 수 있어요. 새 멤버도 기존 채팅과 공유 투두를 볼 수 있어요.</p></div>
            <button class="crew-button" type="button" data-discoverable aria-label="공개 참여" aria-pressed="false" disabled>꺼짐</button>
          </div>
          <div class="crew-setting">
            <div><h4>초대 코드</h4><p>코드를 받은 친구가 크루에 참여할 수 있어요.</p></div>
            <button class="crew-button" type="button" data-invite aria-expanded="false" aria-controls="crewInvite">코드 보기</button>
          </div>
          <div id="crewInvite" data-crew-invite hidden></div>
          <div class="crew-setting">
            <div><h4>크루 삭제</h4><p>이 크루의 채팅과 공유 설정이 삭제돼요.</p></div>
            <button class="crew-button danger" type="button" data-delete>삭제</button>
          </div>` : `<div class="crew-setting">
            <div><h4>크루 나가기</h4><p>이 크루에서 공유한 내 투두가 숨겨져요.</p></div>
            <button class="crew-button danger" type="button" data-leave>나가기</button>
          </div>`}
          <p class="crew-status" data-crew-controls role="status"></p>
        </div>
      </section>
    </div>`;

    const paneButtons = detail.querySelectorAll('[data-pane]');
    const controls = detail.querySelector('[data-crew-controls]');
    const date = detail.querySelector('[data-crew-date]');
    const share = detail.querySelector('[data-share]');
    const shareStatus = detail.querySelector('[data-share-status]');
    const tasks = detail.querySelector('[data-crew-tasks]');
    const chat = detail.querySelector('.crew-chat');
    const form = detail.querySelector('.crew-chat-form');
    const chatStatus = detail.querySelector('[data-chat-status]');
    const discoveryButton = detail.querySelector('[data-discoverable]');
    const isCurrent = () => root === page && chat.isConnected;
    let activePane = 'chat';
    let tasksRequest = null;
    let sharing = false;
    let updatingShare = false;
    let chatLoading = false;
    let chatRefreshPending = false;
    let chatHtml = '';
    let followLatest = true;
    let discoveryBusy = false;

    const scrollToLatest = () => { chat.scrollTop = chat.scrollHeight; };
    chat.onscroll = () => {
      if (chat.clientHeight) followLatest = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 32;
    };
    const chatResize = new ResizeObserver(() => {
      if (activePane === 'chat' && followLatest) scrollToLatest();
    });
    chatResize.observe(chat);

    detail.querySelector('[data-back]').onclick = () => goHome(page);
    for (const button of paneButtons) {
      button.onclick = () => {
        if (activePane === button.dataset.pane) return;
        activePane = button.dataset.pane;
        for (const item of paneButtons) {
          if (item === button) item.setAttribute('aria-current', 'page');
          else item.removeAttribute('aria-current');
        }
        for (const panel of detail.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== activePane;
        if (activePane === 'chat') loadChat();
        if (activePane === 'tasks') loadTasks();
        if (activePane === 'manage' && owner) loadDiscovery();
      };
    }

    async function loadTasks() {
      const day = date.value;
      if (!day || updatingShare || tasksRequest?.day === day) return;
      const request = { day };
      tasksRequest = request;
      const { data, error } = await client.rpc('read_crew_tasks', { p_crew_id: crew.id, p_day: day });
      if (!isCurrent() || tasksRequest !== request) return;
      tasksRequest = null;
      if (date.value !== day || updatingShare) return;
      if (error) {
        share.disabled = true;
        if (!tasks.dataset.loaded) tasks.textContent = '공유 투두를 불러오지 못했어요.';
        return;
      }
      sharing = data.some((entry) => entry.user_id === userId);
      share.disabled = false;
      share.setAttribute('aria-pressed', String(sharing));
      share.textContent = sharing ? '켜짐' : '꺼짐';
      const html = data.map((entry) => `<section class="crew-task-group">
        <h4>${esc(entry.display_name)}${entry.user_id === userId ? ' <small>나</small>' : ''}</h4>
        ${entry.tasks.length ? `<ul>${entry.tasks.map((task) => `<li${task.done ? ' class="done"' : ''}>
          <span class="crew-task-check" role="img" aria-label="${task.done ? '완료' : '미완료'}">${task.done ? '✓' : ''}</span>
          <span>${esc(task.text)}</span>
        </li>`).join('')}</ul>` : '<p class="crew-muted">이 날짜에 등록된 투두가 없어요.</p>'}
      </section>`).join('') || '<p class="crew-muted crew-task-empty">이 날짜에 공유된 투두가 없어요.</p>';
      if (tasks.dataset.html !== html) {
        tasks.innerHTML = html;
        tasks.dataset.html = html;
      }
      tasks.dataset.loaded = 'true';
    }

    date.onchange = () => {
      tasksRequest = null;
      share.disabled = true;
      shareStatus.textContent = '';
      delete tasks.dataset.html;
      delete tasks.dataset.loaded;
      tasks.textContent = date.value ? '불러오는 중…' : '날짜를 선택해 주세요.';
      loadTasks();
    };
    share.onclick = async () => {
      tasksRequest = null;
      updatingShare = true;
      share.disabled = true;
      shareStatus.textContent = '';
      const row = { crew_id: crew.id, user_id: userId, day: date.value };
      const { error } = sharing
        ? await client.from('crew_shared_days').delete().match(row)
        : await client.from('crew_shared_days').upsert(row, { ignoreDuplicates: true });
      if (!isCurrent()) return;
      updatingShare = false;
      if (error) shareStatus.textContent = '공유 설정을 바꾸지 못했어요. 다시 시도해 주세요.';
      loadTasks();
    };

    async function loadChat() {
      if (chatLoading) { chatRefreshPending = true; return; }
      chatLoading = true;
      const { data, error } = await client.from('crew_messages')
        .select('id,body,created_at,sender_id,sender:profiles(display_name)')
        .eq('crew_id', crew.id).order('id', { ascending: false }).limit(60);
      chatLoading = false;
      if (!isCurrent()) return;
      if (error) {
        if (!chatHtml) chat.textContent = '채팅을 불러오지 못했어요.';
      } else {
        const html = data.reverse().map((message, index, messages) => {
          const time = new Date(message.created_at);
          const previous = messages[index - 1];
          const mine = message.sender_id === userId;
          const grouped = previous?.sender_id === message.sender_id &&
            Math.floor(Date.parse(previous.created_at) / 60000) === Math.floor(time.getTime() / 60000);
          return `<article class="crew-message${mine ? ' mine' : ''}${grouped ? ' continued' : ''}">
            ${grouped ? '' : `<div class="crew-message-meta"><b>${mine ? '나' : esc(message.sender?.display_name || '크루 멤버')}</b>
            <time datetime="${time.toISOString()}">${time.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</time></div>`}
            <p>${esc(message.body)}</p>
          </article>`;
        }).join('') || '<p class="crew-chat-empty">첫 메시지를 보내 보세요.</p>';
        if (chatHtml !== html) {
          const scrollTop = chat.scrollTop;
          chat.innerHTML = html;
          if (followLatest) scrollToLatest();
          else chat.scrollTop = scrollTop;
          chatHtml = html;
        }
      }
      if (chatRefreshPending) {
        chatRefreshPending = false;
        loadChat();
      }
    }

    form.onsubmit = async (event) => {
      event.preventDefault();
      const input = form.elements.message;
      const body = input.value.trim();
      if (!body) { input.focus(); return; }
      const button = form.querySelector('button');
      if (button.disabled) return;
      button.disabled = true;
      chatStatus.textContent = '';
      const { error } = await client.from('crew_messages').insert({ crew_id: crew.id, sender_id: userId, body });
      if (!isCurrent()) return;
      button.disabled = false;
      if (error) { chatStatus.textContent = '전송하지 못했어요. 다시 시도해 주세요.'; return; }
      if (input.value.trim() === body) input.value = '';
      followLatest = true;
      scrollToLatest();
      loadChat();
    };

    function displayDiscovery(enabled) {
      discoveryButton.setAttribute('aria-pressed', String(enabled));
      discoveryButton.textContent = enabled ? '켜짐' : '꺼짐';
      discoveryButton.disabled = false;
    }

    async function loadDiscovery() {
      if (discoveryBusy) return;
      discoveryBusy = true;
      discoveryButton.disabled = true;
      controls.textContent = '';
      const { data, error } = await client.from('crews').select('is_discoverable').eq('id', crew.id).single();
      if (!isCurrent()) return;
      discoveryBusy = false;
      if (error) {
        controls.textContent = '공개 참여 설정을 읽지 못했어요.';
        return;
      }
      displayDiscovery(data.is_discoverable);
    }

    if (owner) {
      discoveryButton.onclick = async () => {
        const enabled = discoveryButton.getAttribute('aria-pressed') === 'true';
        discoveryBusy = true;
        discoveryButton.disabled = true;
        controls.textContent = '';
        const { data, error } = await client.rpc('set_crew_discoverable', { p_crew_id: crew.id, p_enabled: !enabled });
        if (!isCurrent()) return;
        discoveryBusy = false;
        if (error) controls.textContent = '공개 참여 설정을 바꾸지 못했어요.';
        displayDiscovery(error ? enabled : data);
      };
      const deleteButton = detail.querySelector('[data-delete]');
      deleteButton.onclick = async () => {
        if (!window.confirm(`‘${crew.name}’ 크루를 삭제할까요? 채팅과 공유 설정은 복구할 수 없어요.`)) return;
        deleteButton.disabled = true;
        controls.textContent = '';
        const { error } = await client.rpc('delete_crew', { p_crew_id: crew.id });
        if (!isCurrent()) return;
        if (error) {
          controls.textContent = '크루를 삭제하지 못했어요.';
          deleteButton.disabled = false;
          return;
        }
        goHome(page);
      };
      const invite = detail.querySelector('[data-crew-invite]');
      const button = detail.querySelector('[data-invite]');
      button.onclick = async () => {
        invite.hidden = !invite.hidden;
        button.setAttribute('aria-expanded', String(!invite.hidden));
        if (invite.hidden || invite.querySelector('input')) return;
        button.disabled = true;
        invite.textContent = '초대 코드를 불러오는 중…';
        const { data, error } = await client.from('crew_invites').select('code').eq('crew_id', crew.id).single();
        if (!isCurrent()) return;
        button.disabled = false;
        if (error) {
          invite.hidden = true;
          button.setAttribute('aria-expanded', 'false');
          controls.textContent = '초대 코드를 불러오지 못했어요.';
          return;
        }
        controls.textContent = '';
        invite.innerHTML = `<div class="crew-invite"><input aria-label="크루 초대 코드" readonly value="${esc(data.code)}"><button class="crew-button" type="button">복사</button></div><p class="crew-status" role="status"></p>`;
        invite.querySelector('button').onclick = async () => {
          const input = invite.querySelector('input');
          const status = invite.querySelector('[role="status"]');
          try {
            await navigator.clipboard.writeText(input.value);
            status.textContent = '초대 코드를 복사했어요.';
          } catch {
            input.focus();
            input.select();
            status.textContent = '선택된 코드를 복사해 주세요.';
          }
        };
      };
    } else {
      const button = detail.querySelector('[data-leave]');
      button.onclick = async () => {
        if (!window.confirm('크루에서 나가면 이 크루에 공유한 투두가 숨겨져요. 나갈까요?')) return;
        button.disabled = true;
        const { error } = await client.from('crew_members').delete().match({ crew_id: crew.id, user_id: userId });
        if (!isCurrent()) return;
        if (error) {
          controls.textContent = '크루에서 나가지 못했어요.';
          button.disabled = false;
          return;
        }
        goHome(page);
      };
    }
    loadChat();
    const taskPolling = setInterval(() => {
      if (!document.hidden && activePane === 'tasks') loadTasks();
    }, 4000);
    const chatPolling = setInterval(() => {
      if (!document.hidden && activePane === 'chat' && !chatLoading) loadChat();
    }, 1000);
    stopPolling = () => {
      clearInterval(taskPolling);
      clearInterval(chatPolling);
      chatResize.disconnect();
    };
  }

  return { show, close, goHome };
}
