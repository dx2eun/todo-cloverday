(() => {
  const ready = () => window.supabase && window.TODOMATE_SUPABASE_URL && window.TODOMATE_SUPABASE_ANON_KEY;
  const client = ready() ? window.supabase.createClient(window.TODOMATE_SUPABASE_URL, window.TODOMATE_SUPABASE_ANON_KEY) : null;
  let user = null;
  let selectedFriend = null;
  let cloudTimer = null;

  const style = document.createElement('style');
  style.textContent = `
    /* TodoMate reference UI: light Feed layout */
    :root {
      --tm-text: #111111;
      --tm-muted: #9a9a9a;
      --tm-light: #d9dcda;
      --tm-line: #eeeeee;
      --tm-green: #7fbe35;
      --tm-page: #ffffff;
    }
    html, body { background:#fff !important; color:var(--tm-text) !important; }
    body { font-family: Arial, 'Noto Sans KR', sans-serif !important; overflow-x:hidden; }
    .app { width:100% !important; max-width:none !important; min-height:100vh; margin:0 !important; background:#fff !important; border:0 !important; }
    .top { height:118px !important; padding:0 72px !important; background:#fff !important; border-bottom:1px solid #f0f0f0 !important; position:relative !important; backdrop-filter:none !important; }
    .brand { color:#111 !important; font-size:20px !important; gap:12px !important; letter-spacing:-.5px !important; }
    .logo { width:34px !important; height:34px !important; border-radius:50% !important; border:3px solid #111 !important; background:#fff !important; color:#111 !important; font-size:20px !important; }
    .topright { gap:27px !important; }
    .topright .profile { display:none !important; }
    .topbtn { width:35px !important; height:35px !important; padding:0 !important; border:0 !important; background:none !important; color:#111 !important; font-size:26px !important; line-height:1 !important; }
    #showDone { font-size:25px !important; }
    #showDone::after { content:''; }
    #studyOpen { font-size:0 !important; }
    #studyOpen::after { content:'♡'; font-size:35px; line-height:35px; font-family:Arial,sans-serif; }
    #settings { font-size:0 !important; }
    #settings::after { content:'☰'; font-size:28px; line-height:35px; }

    .layout { display:grid !important; grid-template-columns:minmax(540px,43%) minmax(650px,57%) !important; min-height:calc(100vh - 118px) !important; }
    .left { border-right:0 !important; padding:48px 72px 70px !important; }
    .right { width:100% !important; max-width:none !important; padding:52px 72px 70px !important; }

    .tm-friends-strip { display:flex; align-items:center; gap:10px; height:42px; margin:0 0 42px; }
    .tm-friend-avatar, .tm-friend-add { width:40px; height:40px; border-radius:50%; display:grid; place-items:center; box-sizing:border-box; }
    .tm-friend-avatar { border:2px solid #111; background:#fff; color:#111; font-size:17px; cursor:pointer; overflow:hidden; }
    .tm-friend-avatar span { font-size:18px; }
    .tm-friend-add { border:1px solid #ddd; background:#fff; color:#222; font-size:28px; font-weight:300; cursor:pointer; }
    .tm-friend-avatar:hover,.tm-friend-add:hover { background:#f7f7f7; }

    .solo-profile { display:block !important; padding:0 0 42px !important; border:0 !important; }
    .solo-avatar { display:none !important; }
    .solo-profile h1 { margin:0 !important; font-size:36px !important; line-height:1.1 !important; letter-spacing:-1.6px !important; color:#111 !important; font-weight:700 !important; }
    .solo-profile p { margin:13px 0 0 !important; color:#aaa !important; font-size:16px !important; }

    .calendarhead { margin:0 0 22px !important; }
    .calendarhead strong { font-size:18px !important; color:#111 !important; font-weight:700 !important; }
    .caltools { gap:15px !important; }
    .caltools button { padding:3px !important; color:#111 !important; font-size:27px !important; }
    #today { display:none !important; }
    .viewtoggle { display:none !important; }
    .grid { width:100%; }
    .weekday { color:#9e9e9e !important; font-size:11px !important; padding:8px 0 12px !important; }
    .date { height:63px !important; color:#aaa !important; font-size:12px !important; border-radius:0 !important; background:transparent !important; }
    .date:hover { background:#fafafa !important; }
    .date.dim { color:#d9d9d9 !important; }
    .date.today:not(.selected) { color:#111 !important; font-weight:700 !important; }
    .date:before { width:34px !important; height:34px !important; top:5px !important; }
    .date.selected { color:#111 !important; box-shadow:none !important; background:transparent !important; font-weight:700 !important; }
    .date.selected:before { --petal:#86c53d !important; }
    .date.selected:after { background:#111 !important; height:2px !important; width:14px !important; bottom:4px !important; }
    .dots { display:none !important; }
    .calendarfoot { display:none !important; }

    .goal-head, .goals { display:none !important; }
    .daytop { display:flex !important; align-items:center !important; justify-content:center !important; text-align:center !important; padding:0 !important; }
    .daytop > div:first-child { width:100% !important; }
    .daytop .kicker, .daytop p, .daystats { display:none !important; }
    .daytop h1 { font-family:Georgia,'Noto Sans KR',serif !important; font-size:44px !important; line-height:1 !important; color:#111 !important; margin:0 0 35px !important; letter-spacing:-2px !important; }
    .tabs { display:none !important; }
    .content { padding:0 !important; }

    .newtask { height:51px !important; border:0 !important; border-radius:0 !important; background:#f6f6f6 !important; padding:0 8px 0 15px !important; margin:0 0 28px !important; }
    .newtask .plus { color:#777 !important; font-size:19px !important; }
    .newtask input { color:#222 !important; font-size:13px !important; background:transparent !important; }
    .newtask input::placeholder { color:#999 !important; }
    .newtask select { color:#999 !important; background:#f6f6f6 !important; font-size:11px !important; }
    .newtask button { background:#111 !important; border-radius:0 !important; padding:11px 15px !important; font-size:11px !important; }

    .goalgroup { margin:0 0 28px !important; }
    .grouphead { display:inline-flex !important; min-width:175px !important; height:51px !important; align-items:center !important; gap:10px !important; padding:0 9px 0 13px !important; margin:0 0 6px !important; background:#f4f4f4 !important; border-radius:8px !important; }
    .grouphead .bar { width:24px !important; height:24px !important; border-radius:5px !important; background:#e5e5e5 !important; position:relative !important; }
    .grouphead .bar:after { content:'✿'; position:absolute; inset:0; display:grid; place-items:center; color:#aaa; font-size:13px; }
    .grouphead strong { font-size:15px !important; color:var(--c) !important; font-weight:700 !important; }
    .grouphead small { display:none !important; }
    .grouphead button { width:29px !important; min-width:29px !important; height:29px !important; min-height:29px !important; margin-left:auto !important; border-radius:50% !important; background:#fff !important; color:#111 !important; font-size:21px !important; }
    .item { min-height:58px !important; padding:7px 4px !important; gap:12px !important; border-bottom:0 !important; }
    .item:hover { background:transparent !important; }
    .check { width:32px !important; height:32px !important; border:0 !important; border-radius:50% !important; background:radial-gradient(circle at 30% 30%,#dedede 0 41%,transparent 43%),radial-gradient(circle at 70% 30%,#dedede 0 41%,transparent 43%),radial-gradient(circle at 30% 70%,#dedede 0 41%,transparent 43%),radial-gradient(circle at 70% 70%,#dedede 0 41%,transparent 43%) !important; color:#fff !important; font-size:13px !important; }
    .item.done .check { background:var(--c) !important; }
    .tasktitle { font-size:16px !important; color:#222 !important; }
    .item.done .tasktitle { color:#aaa !important; text-decoration:none !important; }
    .routine .tasktitle { color:#aaa !important; }
    .itemtools { opacity:.35 !important; gap:7px !important; }
    .itemtools button { min-width:30px !important; min-height:30px !important; color:#aaa !important; font-size:17px !important; }
    .empty { color:#aaa !important; }

    .diary { border:0 !important; border-top:1px solid #eee !important; border-radius:0 !important; padding:20px 0 !important; background:#fff !important; }
    .diary textarea { background:#fff !important; color:#222 !important; }
    .routine-form input,.routine-form select { background:#fff !important; border:1px solid #eee !important; color:#222 !important; }
    .routine-form button,.diary-actions button,.savebtn { background:#111 !important; }
    .statsgrid .stat,.stat { background:#fff !important; border:1px solid #eee !important; border-radius:0 !important; }

    .modalbg { background:#0004 !important; }
    .modal { background:#fff !important; color:#111 !important; border-radius:0 !important; box-shadow:0 15px 60px #0002 !important; }
    .modal h3 { color:#111 !important; }
    .modal input,.modal select { background:#fff !important; color:#111 !important; border:1px solid #ddd !important; border-radius:0 !important; }
    .cancelbtn { background:#f2f2f2 !important; color:#222 !important; border-radius:0 !important; }

    .tm-friend-panel { position:fixed; inset:0; z-index:80; display:none; background:#fff; overflow:auto; }
    .tm-friend-panel.open { display:block; }
    .tm-friend-panel header { height:118px; border-bottom:1px solid #eee; display:flex; align-items:center; justify-content:space-between; padding:0 72px; }
    .tm-friend-panel header strong { font-family:Georgia,serif; font-size:40px; color:#111; }
    .tm-friend-panel header button { border:0; background:none; font-size:30px; color:#111; cursor:pointer; }
    .tm-friend-inner { max-width:1180px; margin:0 auto; padding:70px 50px; display:grid; grid-template-columns:330px 1fr; gap:90px; }
    .tm-friend-code { color:#999; font-size:13px; line-height:1.8; margin-bottom:25px; }
    .tm-friend-code b { color:#111; letter-spacing:1px; }
    .tm-friend-addform { display:flex; border-bottom:1px solid #222; margin-bottom:32px; }
    .tm-friend-addform input { flex:1; border:0; outline:0; height:42px; font-size:13px; }
    .tm-friend-addform button { border:0; background:#111; color:#fff; padding:0 16px; font-size:11px; }
    .tm-friend-list h3 { font-size:14px; margin:0 0 14px; }
    .tm-friend-row { display:flex; align-items:center; min-height:48px; border-bottom:1px solid #f1f1f1; font-size:13px; }
    .tm-friend-row button { margin-left:auto; border:0; background:none; color:#999; cursor:pointer; }
    .tm-friend-plan h2 { font-family:Georgia,serif; font-size:34px; margin:0 0 25px; }
    .tm-friend-plan .item { border-bottom:0; }
    .tm-friend-close { cursor:pointer; }

    @media(max-width:900px) {
      .top { padding:0 28px !important; }
      .layout { grid-template-columns:42% 58% !important; }
      .left { padding:38px 30px 50px !important; }
      .right { padding:45px 32px 55px !important; }
      .solo-profile h1 { font-size:29px !important; }
      .solo-profile p { font-size:13px !important; }
      .daytop h1 { font-size:38px !important; }
      .tm-friend-inner { grid-template-columns:1fr; gap:45px; }
    }
    @media(max-width:620px) {
      .top { height:70px !important; padding:0 20px !important; }
      .brand { font-size:17px !important; }
      .logo { width:29px !important; height:29px !important; font-size:17px !important; }
      .topright { gap:11px !important; }
      .topbtn { width:31px !important; height:31px !important; font-size:22px !important; }
      #studyOpen::after { font-size:29px; }
      #settings::after { font-size:23px; }
      .layout { display:flex !important; flex-direction:column !important; }
      .left { padding:30px 22px 15px !important; border:0 !important; }
      .tm-friends-strip { margin-bottom:28px; }
      .solo-profile { padding-bottom:28px !important; }
      .solo-profile h1 { font-size:27px !important; }
      .calendarhead strong { font-size:18px !important; }
      .date { height:55px !important; font-size:11px !important; }
      .date:before { width:30px !important; height:30px !important; }
      .right { padding:29px 22px 55px !important; }
      .daytop h1 { font-size:34px !important; margin-bottom:25px !important; }
      .newtask { height:47px !important; }
      .grouphead { height:44px !important; min-width:150px !important; }
      .tasktitle { font-size:14px !important; }
      .item { min-height:48px !important; }
      .check { width:29px !important; height:29px !important; }
      .tm-friend-panel header { height:70px; padding:0 22px; }
      .tm-friend-panel header strong { font-size:30px; }
      .tm-friend-inner { padding:35px 22px; }
    }
  `;
  document.head.appendChild(style);

  function syncLocalPlan() {
    if (!client || !user) return;
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(async () => {
      try {
        const raw = localStorage.getItem('mate-local-v3');
        if (!raw) return;
        const data = JSON.parse(raw);
        await client.from('plans').upsert({ user_id:user.id, data:{tasks:data.tasks||{}, goals:data.goals||[], routines:data.routines||[]}, updated_at:new Date().toISOString() });
      } catch (e) { console.error('plan sync failed',e); }
    }, 500);
  }

  function makeFriendsStrip() {
    if (document.querySelector('.tm-friends-strip')) return;
    const profile = document.querySelector('.solo-profile');
    if (!profile) return;
    const strip = document.createElement('div');
    strip.className = 'tm-friends-strip';
    strip.innerHTML = `<button class="tm-friend-avatar" id="tmMe" title="내 계획"><span>🌱</span></button><button class="tm-friend-add" id="tmFriendAdd" title="친구 추가">+</button>`;
    profile.parentNode.insertBefore(strip, profile);
    $('#tmFriendAdd').onclick = openFriends;
    $('#tmMe').onclick = () => { if (selectedFriend) { selectedFriend=null; closeFriends(); } };
  }

  function panel() {
    let p = document.querySelector('.tm-friend-panel');
    if (!p) {
      p = document.createElement('section');
      p.className='tm-friend-panel';
      p.innerHTML=`<header><strong>Friends</strong><button class="tm-friend-close" aria-label="닫기">×</button></header><div class="tm-friend-inner"><section><div class="tm-friend-code" id="tmFriendCode">로그인하면 친구 코드를 확인할 수 있어요.</div><form class="tm-friend-addform" id="tmFriendForm"><input id="tmFriendCodeInput" maxlength="20" placeholder="친구 코드 입력"><button>추가</button></form><div class="tm-friend-list"><h3>친구</h3><div id="tmFriendList"></div></div></section><section class="tm-friend-plan" id="tmFriendPlan"><div style="color:#aaa;font-size:13px">친구를 선택하면 계획을 볼 수 있어요.</div></section></div>`;
      document.body.appendChild(p);
      p.querySelector('.tm-friend-close').onclick=closeFriends;
      p.querySelector('#tmFriendForm').onsubmit=sendRequest;
    }
    return p;
  }

  function closeFriends(){ panel().classList.remove('open'); }
  async function openFriends(){
    const p=panel(); p.classList.add('open');
    if(!client){
      p.querySelector('#tmFriendCode').textContent='Supabase 설정 후 친구 기능을 사용할 수 있어요.';
      p.querySelector('#tmFriendForm').style.display='none';
      p.querySelector('#tmFriendList').innerHTML='<span style="color:#999">로그인 기능이 설정되지 않았어요.</span>';
      return;
    }
    if(!user){
      p.querySelector('#tmFriendCode').innerHTML='<button id="tmFriendLogin" style="border:0;background:#111;color:#fff;padding:10px 14px">로그인 / 가입</button>';
      p.querySelector('#tmFriendForm').style.display='none';
      p.querySelector('#tmFriendLogin').onclick=authDialog;
      return;
    }
    p.querySelector('#tmFriendForm').style.display='flex';
    await ensureProfile();
    const {data:me}=await client.from('profiles').select('friend_code').eq('id',user.id).maybeSingle();
    p.querySelector('#tmFriendCode').innerHTML=`내 친구 코드 <b>${esc(me?.friend_code||'-')}</b><br>친구에게 코드를 공유해 주세요.`;
    await renderFriends();
  }

  function authDialog(){
    if(!client) return;
    $('#modal').innerHTML=`<h3>친구 기능 로그인</h3><input id="mateEmail" type="email" placeholder="이메일"><input id="matePassword" type="password" minlength="6" placeholder="비밀번호 (6자 이상)"><input id="mateName" placeholder="표시 이름 (가입 시)" maxlength="30"><div class="modalfoot"><button class="cancelbtn" id="mateClose">닫기</button><button class="cancelbtn" id="mateSignup">가입</button><button class="savebtn" id="mateLogin">로그인</button></div>`;
    $('#modalbg').classList.add('open');
    $('#mateClose').onclick=()=>$('#modalbg').classList.remove('open');
    $('#mateSignup').onclick=async()=>{const email=$('#mateEmail').value.trim(),password=$('#matePassword').value,name=$('#mateName').value.trim();if(!email||password.length<6)return toast('이메일과 6자 이상 비밀번호를 입력해 주세요.');const code='MATE-'+crypto.randomUUID().replaceAll('-','').slice(0,8).toUpperCase();const {error}=await client.auth.signUp({email,password,options:{data:{display_name:name||email.split('@')[0],friend_code:code}}});if(error)return toast(error.message);toast('가입했어요. 이메일 인증이 필요하면 메일을 확인해 주세요.');};
    $('#mateLogin').onclick=async()=>{const {error}=await client.auth.signInWithPassword({email:$('#mateEmail').value.trim(),password:$('#matePassword').value});if(error)return toast(error.message);$('#modalbg').classList.remove('open');};
  }

  async function ensureProfile(){
    if(!client||!user)return null;
    const meta=user.user_metadata||{};
    let {data}=await client.from('profiles').select('id,display_name,friend_code').eq('id',user.id).maybeSingle();
    if(data)return data;
    const code=meta.friend_code||'MATE-'+crypto.randomUUID().replaceAll('-','').slice(0,8).toUpperCase();
    const res=await client.from('profiles').upsert({id:user.id,display_name:meta.display_name||user.email?.split('@')[0]||'친구',friend_code:code}).select().single();
    return res.data||null;
  }

  async function sendRequest(e){
    e.preventDefault();
    const code=$('#tmFriendCodeInput').value.trim().toUpperCase();
    if(!code||!user)return;
    const {data:target}=await client.from('profiles').select('id').eq('friend_code',code).maybeSingle();
    if(!target)return toast('해당 친구 코드를 찾을 수 없어요.');
    if(target.id===user.id)return toast('내 코드는 추가할 수 없어요.');
    const {error}=await client.from('friend_requests').insert({requester_id:user.id,receiver_id:target.id});
    if(error)return toast(error.code==='23505'?'이미 요청했거나 친구예요.':'친구 요청을 보내지 못했어요.');
    $('#tmFriendCodeInput').value=''; toast('친구 요청을 보냈어요.'); renderFriends();
  }

  async function renderFriends(){
    if(!user)return;
    const p=panel();
    const [{data:incoming},{data:outgoing},{data:links}]=await Promise.all([
      client.from('friend_requests').select('id,requester_id').eq('receiver_id',user.id).eq('status','pending'),
      client.from('friend_requests').select('id,receiver_id').eq('requester_id',user.id).eq('status','pending'),
      client.from('friendships').select('friend_id').eq('user_id',user.id)
    ]);
    const ids=[...(incoming||[]).map(x=>x.requester_id),...(outgoing||[]).map(x=>x.receiver_id),...(links||[]).map(x=>x.friend_id)];
    const unique=[...new Set(ids)];
    const {data:profiles}=unique.length?await client.from('profiles').select('id,display_name').in('id',unique):{data:[]};
    const map=new Map((profiles||[]).map(x=>[x.id,x]));
    let html='';
    for(const x of incoming||[]) html+=`<div class="tm-friend-row"><span>${esc(map.get(x.requester_id)?.display_name||'친구')} · 요청</span><button data-accept="${x.id}">수락</button></div>`;
    for(const x of outgoing||[]) html+=`<div class="tm-friend-row"><span>${esc(map.get(x.receiver_id)?.display_name||'친구')} · 대기</span></div>`;
    for(const x of links||[]) html+=`<div class="tm-friend-row"><span>${esc(map.get(x.friend_id)?.display_name||'친구')}</span><button data-view="${x.friend_id}">계획 보기</button></div>`;
    p.querySelector('#tmFriendList').innerHTML=html||'<span style="color:#aaa;font-size:13px">아직 친구가 없어요.</span>';
    p.querySelectorAll('[data-accept]').forEach(b=>b.onclick=async()=>{const {error}=await client.from('friend_requests').update({status:'accepted'}).eq('id',b.dataset.accept);if(error)return toast('요청을 수락하지 못했어요.');renderFriends();});
    p.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>showFriendPlan(b.dataset.view,map.get(b.dataset.view)?.display_name||'친구'));
  }

  async function showFriendPlan(id,name){
    selectedFriend=id;
    const p=panel();
    const box=p.querySelector('#tmFriendPlan');
    box.innerHTML='<div style="color:#aaa;font-size:13px">계획을 불러오는 중…</div>';
    const {data,error}=await client.from('plans').select('data,updated_at').eq('user_id',id).maybeSingle();
    if(error){box.innerHTML='<div style="color:#999">친구의 계획을 읽지 못했어요.</div>';return;}
    const plan=data?.data||{};
    const tasks=plan.tasks||{};
    const todayKey=new Date();
    const k=`${todayKey.getFullYear()}-${String(todayKey.getMonth()+1).padStart(2,'0')}-${String(todayKey.getDate()).padStart(2,'0')}`;
    const arr=(tasks[k]||[]).filter(x=>!x.skipped);
    const goals=plan.goals||[];
    box.innerHTML=`<h2>${esc(name)}님의 계획</h2>${arr.length?arr.map(t=>{const g=goals.find(x=>x.id===t.goal);return `<article class="item ${t.done?'done':''}" style="--c:${g?.color||'#aaa'}"><span class="check">${t.done?'✓':''}</span><span class="tasktitle">${esc(t.text)}</span></article>`}).join(''):'<div style="color:#aaa;font-size:13px">오늘 등록된 할 일이 없어요.</div>'}<p style="color:#aaa;font-size:11px;margin-top:30px">친구의 일기와 개인 기록은 공유하지 않아요.</p>`;
  }

  if(client){
    client.auth.getSession().then(({data})=>{user=data.session?.user||null;syncLocalPlan();});
    client.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;if(user){ensureProfile();syncLocalPlan();}});
  }
  makeFriendsStrip();
  if(window.save){const oldSave=window.save;window.save=function(){const result=oldSave();if(result)syncLocalPlan();return result;};}
})();