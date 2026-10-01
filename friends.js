(() => {
  const configReady = window.TODOMATE_SUPABASE_URL && window.TODOMATE_SUPABASE_ANON_KEY;
  const client = configReady && window.supabase
    ? window.supabase.createClient(window.TODOMATE_SUPABASE_URL, window.TODOMATE_SUPABASE_ANON_KEY)
    : null;
  let user = null, selectedFriend = null, friendDate = null, cloudTimer = 0;
  const style = document.createElement('style');
  style.textContent = `
    .friend-action{border:1px solid #3a443d;background:#222a25;color:#dce6de;border-radius:8px;padding:7px 11px;font-size:10px;cursor:pointer}
    .tabs button[data-tab="friends"]{color:#8fae98}.friend-layout{display:grid;grid-template-columns:minmax(180px, .7fr) minmax(0,1.3fr);gap:16px}
    .friend-box{border:1px solid var(--line);background:#222a25;border-radius:11px;padding:14px}.friend-box h3{margin:0 0 12px;font-size:12px}
    .friend-form{display:flex;gap:6px;margin-bottom:14px}.friend-form input{min-width:0;flex:1;border:1px solid #3a443d;background:#171c19;color:var(--ink);border-radius:7px;padding:9px;font-size:10px}
    .friend-form button,.friend-row button{border:0;border-radius:7px;background:#789687;color:white;padding:8px 10px;font-size:10px;cursor:pointer}
    .friend-row{display:flex;align-items:center;gap:8px;padding:9px 2px;border-bottom:1px solid var(--line);font-size:11px}.friend-row.selected{color:#a8cdb4}.friend-row button{margin-left:auto}.friend-muted{font-size:10px;color:#89958d;line-height:1.7}.friend-code{font:600 12px 'DM Sans',sans-serif;letter-spacing:1px;color:#b7d4bf}.friend-plan-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.friend-plan-head h3{margin:0}.friend-plan-head input{background:#171c19;color:var(--ink);border:1px solid var(--line);border-radius:7px;padding:6px;font-size:10px}.friend-plan .item{padding-left:2px}.friend-modal-note{font-size:10px;color:#89958d;line-height:1.7;margin:4px 0 12px}
    @media(max-width:620px){.friend-layout{grid-template-columns:1fr}.friend-action{padding:6px 8px}}
  `;
  document.head.append(style);
  const action = document.createElement('button'); action.className='friend-action'; action.textContent='친구'; action.type='button'; action.onclick=()=>client?(user?showTab('friends'):authDialog()):toast('친구 기능을 쓰려면 Supabase 설정이 필요해요.');
  document.querySelector('.topright')?.prepend(action);
  const nav = document.querySelector('.tabs');
  if (nav) nav.insertAdjacentHTML('beforeend','<button data-tab="friends">친구</button>');

  function savePlan() {
    if (!client || !user) return;
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(async () => {
      const data={tasks:db.tasks,goals:db.goals,routines:db.routines};
      const {error}=await client.from('plans').upsert({user_id:user.id,data,updated_at:new Date().toISOString()});
      if(error) console.error('Plan sync failed',error);
    },500);
  }
  const localSave=save;
  save=function(){const ok=localSave(); if(ok) savePlan(); return ok;};

  function authDialog(){
    $('#modal').innerHTML='<h3>친구와 계획 공유하기</h3><p class="friend-modal-note">이메일로 가입하면 나만의 친구 코드가 생겨요. 친구 코드를 입력해 요청을 보내고, 서로 수락하면 할 일 계획을 볼 수 있습니다.</p><form id="mateAuthForm"><input id="mateEmail" type="email" autocomplete="email" placeholder="이메일" required><input id="matePassword" type="password" autocomplete="current-password" minlength="6" placeholder="비밀번호 (6자 이상)" required><input id="mateName" maxlength="30" placeholder="표시 이름 (가입할 때)" autocomplete="nickname"><div class="modalfoot"><button type="button" class="cancelbtn" id="mateClose">닫기</button><button type="button" class="cancelbtn" id="mateSignUp">가입</button><button class="savebtn" type="submit">로그인</button></div></form>';
    $('#modalbg').classList.add('open'); $('#mateClose').onclick=()=>$('#modalbg').classList.remove('open');
    $('#mateSignUp').onclick=async()=>{const email=$('#mateEmail').value.trim(),password=$('#matePassword').value,name=$('#mateName').value.trim(); if(!email||password.length<6)return toast('이메일과 6자 이상 비밀번호를 입력해 주세요.'); const code='MATE-'+crypto.randomUUID().replaceAll('-','').slice(0,8).toUpperCase(); const {error}=await client.auth.signUp({email,password,options:{data:{display_name:name||email.split('@')[0],friend_code:code}}}); if(error)return toast(error.message); toast('가입했어요. 이메일 인증이 필요하면 메일을 확인해 주세요.');};
    $('#mateAuthForm').onsubmit=async e=>{e.preventDefault();const {error}=await client.auth.signInWithPassword({email:$('#mateEmail').value.trim(),password:$('#matePassword').value}); if(error)return toast(error.message); $('#modalbg').classList.remove('open');};
  }
  async function ensureProfile(){
    const meta=user.user_metadata||{};
    let {data:profile}=await client.from('profiles').select('id,display_name,friend_code').eq('id',user.id).maybeSingle();
    if(!profile){const code=meta.friend_code||'MATE-'+crypto.randomUUID().replaceAll('-','').slice(0,8).toUpperCase();const {data,error}=await client.from('profiles').upsert({id:user.id,display_name:meta.display_name||user.email.split('@')[0],friend_code:code}).select().single();if(error){toast('프로필 저장에 실패했어요. Supabase SQL 설정을 확인해 주세요.');console.error(error);return null;}profile=data;}
    return profile;
  }
  async function startSession(session){
    user=session?.user||null;
    if(!user){action.textContent='친구';return;}
    action.textContent='친구 · '+(user.user_metadata?.display_name||user.email.split('@')[0]);
    await ensureProfile();
    const {data,error}=await client.from('plans').select('data').eq('user_id',user.id).maybeSingle();
    if(error){console.error(error);toast('계획 동기화 설정을 확인해 주세요.');return;}
    if(data?.data){db.tasks=data.data.tasks||{};db.goals=data.data.goals||db.goals;db.routines=data.data.routines||[];localSave();renderAll();}
    else savePlan();
  }
  async function signOut(){await client.auth.signOut();user=null;action.textContent='친구';toast('로그아웃했어요.');showTab('tasks');}

  async function friendsPage(){
    if(!client){$('#content').innerHTML='<div class="empty"><span>♧</span><b>친구 계획 공유 설정이 필요해요.</b><br>supabase-config.js와 supabase.sql을 설정한 뒤 배포해 주세요.</div>';return;}
    if(!user){$('#content').innerHTML='<div class="empty"><span>♧</span><b>로그인하고 친구와 계획을 공유해 보세요.</b><br><button class="friend-action" id="friendLogin">로그인 / 가입</button></div>';$('#friendLogin').onclick=authDialog;return;}
    $('#content').innerHTML='<div class="friend-layout"><section class="friend-box"><h3>내 친구 코드</h3><div id="myFriendCode" class="friend-muted">불러오는 중…</div><form class="friend-form" id="friendAdd"><input id="friendCodeInput" maxlength="13" placeholder="친구 코드 입력" aria-label="친구 코드"><button>요청</button></form><div id="friendPending"></div><h3 style="margin-top:17px">친구 목록</h3><div id="friendList" class="friend-muted">불러오는 중…</div><button id="friendLogout" class="friend-action" style="margin-top:14px">로그아웃</button></section><section id="friendPlan" class="friend-box"><div class="friend-muted">친구를 선택하면 계획이 보여요.</div></section></div>';
    $('#friendLogout').onclick=signOut;
    const {data:me}=await client.from('profiles').select('friend_code').eq('id',user.id).single(); $('#myFriendCode').innerHTML=`내 코드 <b class="friend-code">${esc(me.friend_code)}</b> <span>· 친구에게 알려 주세요</span>`;
    $('#friendAdd').onsubmit=async e=>{e.preventDefault();const code=$('#friendCodeInput').value.trim().toUpperCase();const {data:target}=await client.from('profiles').select('id').eq('friend_code',code).maybeSingle();if(!target)return toast('해당 친구 코드를 찾을 수 없어요.');if(target.id===user.id)return toast('내 코드는 추가할 수 없어요.');const {error}=await client.from('friend_requests').insert({requester_id:user.id,receiver_id:target.id});if(error)return toast(error.code==='23505'?'이미 요청했거나 친구예요.':'요청을 보내지 못했어요.');toast('친구 요청을 보냈어요.');friendsPage();};
    const [{data:incoming},{data:outgoing},{data:links}]=await Promise.all([
      client.from('friend_requests').select('id,requester_id').eq('receiver_id',user.id).eq('status','pending'),
      client.from('friend_requests').select('id,receiver_id').eq('requester_id',user.id).eq('status','pending'),
      client.from('friendships').select('friend_id').eq('user_id',user.id)
    ]);
    const ids=[...(incoming||[]).map(x=>x.requester_id),...(outgoing||[]).map(x=>x.receiver_id),...(links||[]).map(x=>x.friend_id)];
    const unique=[...new Set(ids)]; const {data:profiles}=unique.length?await client.from('profiles').select('id,display_name,friend_code').in('id',unique):{data:[]}; const map=new Map((profiles||[]).map(p=>[p.id,p]));
    $('#friendPending').innerHTML=(incoming||[]).map(x=>`<div class="friend-row">${esc(map.get(x.requester_id)?.display_name||'친구')} 요청<button data-accept="${x.id}">수락</button></div>`).join('')+(outgoing||[]).map(x=>`<div class="friend-row friend-muted">${esc(map.get(x.receiver_id)?.display_name||'친구')} · 대기 중</div>`).join('');
    $('#friendPending').querySelectorAll('[data-accept]').forEach(b=>b.onclick=async()=>{const {error}=await client.from('friend_requests').update({status:'accepted'}).eq('id',b.dataset.accept);if(error)return toast('요청을 수락하지 못했어요.');await friendsPage();});
    $('#friendList').innerHTML=(links||[]).map(x=>`<div class="friend-row ${selectedFriend===x.friend_id?'selected':''}"><span>${esc(map.get(x.friend_id)?.display_name||'친구')}</span><button data-friend="${x.friend_id}">계획 보기</button></div>`).join('')||'<span>아직 친구가 없어요. 코드를 공유해 보세요.</span>';
    $('#friendList').querySelectorAll('[data-friend]').forEach(b=>b.onclick=()=>showFriendPlan(b.dataset.friend,map.get(b.dataset.friend)));
    if(selectedFriend&&map.has(selectedFriend))showFriendPlan(selectedFriend,map.get(selectedFriend));
  }
  async function showFriendPlan(id,profile){
    selectedFriend=id;const box=$('#friendPlan');box.innerHTML='<div class="friend-muted">계획을 불러오는 중…</div>';
    const {data,error}=await client.from('plans').select('data,updated_at').eq('user_id',id).maybeSingle();if(error){box.innerHTML='<div class="friend-muted">계획을 읽지 못했어요.</div>';return;}
    const plan=data?.data||{tasks:{},goals:[],routines:[]};const date=friendDate||key(chosen);const tasks=plan.tasks?.[date]||[];const active=tasks.filter(t=>!t.skipped);const dateInput=`<input type="date" id="friendPlanDate" value="${date}">`;
    box.innerHTML=`<div class="friend-plan-head"><h3>${esc(profile?.display_name||'친구')}님의 계획</h3>${dateInput}</div><div class="friend-plan" id="friendPlanTasks">${active.length?active.map(t=>{const goal=(plan.goals||[]).find(g=>String(g.id)===String(t.goal));return `<article class="item ${t.done?'done':''}"><span class="check" aria-hidden="true">${t.done?'✓':''}</span><span class="tasktitle">${esc(t.text)}</span><small style="color:${goal?.color||'#98a49b'}">${esc(goal?.name||'')}</small></article>`}).join(''):'<div class="empty">등록된 할 일이 없어요.</div>'}</div><p class="friend-muted">일기 등 개인 기록은 공유되지 않아요.</p>`;
    $("#friendPlanDate").onchange=()=>{friendDate=$("#friendPlanDate").value;showFriendPlan(id,profile);};
  }

  if(client){client.auth.getSession().then(({data})=>startSession(data.session));client.auth.onAuthStateChange((_event,session)=>{if(session?.user?.id!==user?.id) setTimeout(()=>startSession(session),0);});}
  const oldShowTab=showTab;
  showTab=function(t){if(t==='friends'){tab=t;document.querySelectorAll('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===t));friendsPage();return;}oldShowTab(t);};
  nav?.querySelector('[data-tab="friends"]')?.addEventListener('click',()=>showTab('friends'));
})();
