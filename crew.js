function createCrewPage(client, openLogin) {
  let accountId = null;
  let ready = false;
  let pending = false;
  let selectedCrew = null;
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
    if (accountId !== nextAccountId) selectedCrew = null;
    accountId = nextAccountId;
    ready = Boolean(profile);
    pending = profilePending;
    $('#content').innerHTML = '<div class="crew-layout" id="crewPage"></div>';
    root = $('#crewPage');
    if (!client) {
      root.innerHTML = '<div class="friend-box">크루를 사용하려면 Supabase 설정이 필요해요.</div>';
      return;
    }
    if (!user) {
      root.innerHTML = '<div class="friend-box"><p>로그인하면 크루를 만들거나 초대 코드로 참여할 수 있어요.</p><button type="button" class="friend-btn">로그인</button></div>';
      root.querySelector('button').onclick = openLogin;
      return;
    }
    if (!ready) {
      root.innerHTML = pending
        ? '<div class="friend-box">계정 정보를 확인하는 중이에요.</div>'
        : '<div class="friend-box">계정 정보를 불러오지 못했어요. 페이지를 새로고침해 주세요.</div>';
      return;
    }

    const page = root;
    page.innerHTML = `<aside class="friend-box">
      <h3>내 크루</h3>
      <div class="crew-list" data-crew-list><p class="friend-muted">불러오는 중…</p></div>
      <form class="crew-form" data-action="create">
        <label for="crewName">새 크루 이름</label>
        <input id="crewName" name="name" maxlength="40" required autocomplete="off">
        <button class="friend-btn" type="submit">크루 만들기</button>
      </form>
      <form class="crew-form" data-action="join">
        <label for="crewCode">초대 코드</label>
        <input id="crewCode" name="code" maxlength="32" required autocomplete="off" spellcheck="false">
        <button class="friend-btn ghost" type="submit">참여하기</button>
      </form>
      <p class="crew-status" data-crew-status role="status"></p>
    </aside><div class="crew-detail" data-crew-detail></div>`;
    const status = page.querySelector('[data-crew-status]');
    for (const form of page.querySelectorAll('form')) {
      form.onsubmit = async (event) => {
        event.preventDefault();
        const creating = form.dataset.action === 'create';
        const input = form.elements[creating ? 'name' : 'code'];
        const value = input.value.trim();
        if (!value) { input.focus(); return; }
        if (!creating && !/^[a-f0-9]{32}$/i.test(value)) {
          status.textContent = '초대 코드 32자리를 확인해 주세요.';
          return;
        }
        const button = form.querySelector('button');
        if (button.disabled) return;
        button.disabled = true;
        status.textContent = '';
        const { data, error } = creating
          ? await client.rpc('create_crew', { p_name: value })
          : await client.rpc('join_crew', { p_code: value });
        if (root !== page) return;
        button.disabled = false;
        if (error) {
          status.textContent = error.code === '22023' ? '유효한 초대 코드를 입력해 주세요.' : '요청을 처리하지 못했어요. 다시 시도해 주세요.';
          return;
        }
        form.reset();
        selectedCrew = data;
        loadCrews(page);
      };
    }
    loadCrews(page);
  }

  async function loadCrews(page) {
    const version = ++loadVersion;
    const list = page.querySelector('[data-crew-list]');
    const detail = page.querySelector('[data-crew-detail]');
    const { data, error } = await client.from('crews').select('id,name,owner_id').order('created_at');
    if (root !== page || version !== loadVersion) return;
    if (error) {
      list.innerHTML = '<p class="friend-muted">크루를 불러오지 못했어요.</p><button type="button" class="friend-btn ghost">다시 불러오기</button>';
      list.querySelector('button').onclick = () => loadCrews(page);
      return;
    }
    const active = data.find((crew) => crew.id === selectedCrew) || data[0];
    selectedCrew = active?.id ?? null;
    list.innerHTML = data.map((crew) =>
      `<button type="button" class="crew-choice" aria-pressed="${crew.id === selectedCrew}">${esc(crew.name)}</button>`
    ).join('') || '<p class="friend-muted">참여 중인 크루가 없어요.</p>';
    const buttons = list.querySelectorAll('button');
    buttons.forEach((button, index) => {
      button.onclick = () => {
        if (selectedCrew === data[index].id) return;
        selectedCrew = data[index].id;
        buttons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        openCrew(detail, data[index]);
      };
    });
    if (active) openCrew(detail, active);
    else {
      stopPolling();
      detail.innerHTML = '<section class="friend-box"><p class="friend-muted">크루를 만들거나 초대 코드로 참여해 보세요.</p></section>';
    }
  }

  function openCrew(detail, crew) {
    stopPolling();
    const page = root;
    const userId = accountId;
    const owner = crew.owner_id === userId;
    detail.innerHTML = `<section class="friend-box">
      <div class="crew-heading">
        <h3>${esc(crew.name)}</h3>
        ${owner ? '<button class="friend-btn ghost" type="button" data-invite>초대 코드</button>' : '<button class="friend-btn ghost" type="button" data-leave>크루 나가기</button>'}
      </div>
      <div data-crew-controls></div>
      <div class="crew-heading crew-tasks-heading">
        <h3>공유 투두</h3>
        <input type="date" data-crew-date aria-label="공유 투두 날짜" value="${key(chosen)}">
      </div>
      <button class="friend-btn ghost" type="button" data-share disabled>내 투두 공유하기</button>
      <p class="friend-muted">선택한 날짜의 투두 제목과 완료 상태가 크루에 표시돼요.</p>
      <p class="crew-status" data-share-status role="status"></p>
      <div data-crew-tasks><p class="friend-muted">불러오는 중…</p></div>
    </section><section class="friend-box">
      <h3>크루 채팅</h3>
      <div class="crew-chat" role="log" aria-label="크루 채팅 메시지" tabindex="0"><p class="friend-muted">불러오는 중…</p></div>
      <form class="crew-chat-form">
        <input name="message" maxlength="1000" aria-label="메시지" placeholder="메시지 입력" autocomplete="off" required>
        <button class="friend-btn" type="submit">전송</button>
      </form>
      <p class="crew-status" data-chat-status role="status"></p>
    </section>`;

    const controls = detail.querySelector('[data-crew-controls]');
    const date = detail.querySelector('[data-crew-date]');
    const share = detail.querySelector('[data-share]');
    const shareStatus = detail.querySelector('[data-share-status]');
    const tasks = detail.querySelector('[data-crew-tasks]');
    const chat = detail.querySelector('.crew-chat');
    const form = detail.querySelector('.crew-chat-form');
    const chatStatus = detail.querySelector('[data-chat-status]');
    const isCurrent = () => root === page && chat.isConnected;
    let tasksRequest = null;
    let sharing = false;
    let updatingShare = false;
    let chatLoading = false;
    let chatRefreshPending = false;
    let chatHtml = '';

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
      share.textContent = sharing ? '내 투두 공유 끄기' : '내 투두 공유하기';
      const html = data.map((entry) => `<section class="crew-task-group">
        <h4>${esc(entry.display_name)}${entry.user_id === userId ? ' (나)' : ''}</h4>
        ${entry.tasks.length ? `<ul>${entry.tasks.map((task) => `<li>
          <span role="img" aria-label="${task.done ? '완료' : '미완료'}">${task.done ? '✓' : '○'}</span>
          <span>${esc(task.text)}</span>
        </li>`).join('')}</ul>` : '<p class="friend-muted">이 날 등록된 투두가 없어요.</p>'}
      </section>`).join('') || '<p class="friend-muted">이 날 공유된 투두가 없어요.</p>';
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
        const html = data.reverse().map((message) => {
          const time = new Date(message.created_at);
          return `<article class="crew-message${message.sender_id === userId ? ' mine' : ''}">
            <div><b>${esc(message.sender?.display_name || '크루 멤버')}</b>
            <time datetime="${time.toISOString()}">${time.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</time></div>
            <p>${esc(message.body)}</p>
          </article>`;
        }).join('') || '<p class="friend-muted">첫 메시지를 보내 보세요.</p>';
        if (chatHtml !== html) {
          const stickToBottom = !chatHtml || chat.scrollHeight - chat.scrollTop - chat.clientHeight < 32;
          const scrollTop = chat.scrollTop;
          chat.innerHTML = html;
          chat.scrollTop = stickToBottom ? chat.scrollHeight : scrollTop;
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
      chat.scrollTop = chat.scrollHeight;
      loadChat();
    };

    if (owner) {
      const button = detail.querySelector('[data-invite]');
      button.onclick = async () => {
        button.disabled = true;
        const { data, error } = await client.from('crew_invites').select('code').eq('crew_id', crew.id).single();
        if (!isCurrent()) return;
        button.disabled = false;
        if (error) { controls.textContent = '초대 코드를 불러오지 못했어요.'; return; }
        controls.innerHTML = `<div class="crew-invite"><input aria-label="크루 초대 코드" readonly value="${esc(data.code)}"><button class="friend-btn ghost" type="button">복사</button></div><p class="crew-status" role="status"></p>`;
        controls.querySelector('button').onclick = async () => {
          const input = controls.querySelector('input');
          const status = controls.querySelector('[role="status"]');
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
        selectedCrew = null;
        stopPolling();
        detail.replaceChildren();
        loadCrews(page);
      };
    }
    loadTasks();
    loadChat();
    const taskPolling = setInterval(() => {
      if (!document.hidden) loadTasks();
    }, 4000);
    const chatPolling = setInterval(() => {
      if (!document.hidden && !chatLoading) loadChat();
    }, 1000);
    stopPolling = () => {
      clearInterval(taskPolling);
      clearInterval(chatPolling);
    };
  }

  return { show, close };
}
