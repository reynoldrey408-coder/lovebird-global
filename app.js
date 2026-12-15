// Lovebird Global v2 — Supabase-powered client.
// Set SUPABASE_URL and SUPABASE_ANON_KEY before deployment.
const SUPABASE_URL = window.LOVEBIRD_SUPABASE_URL || "YOUR_SUPABASE_URL";
const SUPABASE_ANON_KEY = window.LOVEBIRD_SUPABASE_ANON_KEY || "YOUR_SUPABASE_ANON_KEY";
const configured = !SUPABASE_URL.startsWith("YOUR_") && !SUPABASE_ANON_KEY.startsWith("YOUR_");
const supabase = configured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

let currentUser = null;
let currentMatchId = null;
let messageChannel = null;

function toast(t){const e=document.getElementById("toast");e.textContent=t;e.style.display="block";setTimeout(()=>e.style.display="none",3500)}
function openAuth(mode){
  document.getElementById("authModal").classList.add("show");
  const login=mode==="login";
  document.getElementById("authTitle").textContent=login?"Welcome back":"Join Lovebird";
  document.getElementById("authDesc").textContent=login?"Log in to your Lovebird account.":"Create your free 18+ profile.";
  document.getElementById("nameField").classList.toggle("hidden",login);
  document.getElementById("countryField").classList.toggle("hidden",login);
  document.getElementById("dobField").classList.toggle("hidden",login);
  document.getElementById("authName").required=!login;
  document.getElementById("authDob").required=!login;
  document.getElementById("authSubmit").textContent=login?"Log in":"Create account";
  document.getElementById("authForm").dataset.mode=mode;
}
function closeAuth(){document.getElementById("authModal").classList.remove("show")}
function ageAtLeast18(dob){const d=new Date(dob+"T00:00:00"), now=new Date();let age=now.getFullYear()-d.getFullYear();const m=now.getMonth()-d.getMonth();if(m<0||(m===0&&now.getDate()<d.getDate()))age--;return age>=18}

document.getElementById("authForm").addEventListener("submit", async e=>{
  e.preventDefault();
  if(!configured){toast("Connect this site to your Supabase project first.");return}
  const mode=e.currentTarget.dataset.mode;
  const email=document.getElementById("authEmail").value.trim();
  const password=document.getElementById("authPassword").value;
  if(mode==="signup"){
    const name=document.getElementById("authName").value.trim();
    const country=document.getElementById("authCountry").value.trim();
    const dob=document.getElementById("authDob").value;
    if(!ageAtLeast18(dob)){toast("Lovebird is for adults 18+ only.");return}
    const {data,error}=await supabase.auth.signUp({email,password,options:{data:{display_name:name},emailRedirectTo:location.origin}});
    if(error){toast(error.message);return}
    if(data.user){
      await supabase.from("profiles").upsert({id:data.user.id,display_name:name,country,date_of_birth:dob});
    }
    closeAuth();toast("Account created. Check your email to verify your address.");
  }else{
    const {error}=await supabase.auth.signInWithPassword({email,password});
    if(error){toast(error.message);return}
    closeAuth();await boot();
  }
});

async function logout(){if(supabase) await supabase.auth.signOut(); currentUser=null; document.getElementById("app").classList.remove("show");document.getElementById("landing").style.display="block";document.getElementById("publicNav").classList.remove("hidden");document.getElementById("userNav").classList.add("hidden");}
function showApp(){document.getElementById("landing").style.display="none";document.getElementById("app").classList.add("show");loadProfile();loadDiscover();loadMatches();}

async function loadProfile(){
  const {data,error}=await supabase.from("profiles").select("*").eq("id",currentUser.id).single();
  if(error){toast(error.message);return}
  document.getElementById("welcome").textContent=`Welcome, ${data.display_name||"Lovebird"}`;
  document.getElementById("pName").value=data.display_name||"";
  document.getElementById("pCountry").value=data.country||"";
  document.getElementById("pBio").value=data.bio||"";
  document.getElementById("pInterest").value=data.interested_in||"everyone";
}
async function saveProfile(){
  const payload={display_name:document.getElementById("pName").value.trim(),country:document.getElementById("pCountry").value.trim(),bio:document.getElementById("pBio").value.trim(),interested_in:document.getElementById("pInterest").value};
  const {error}=await supabase.from("profiles").update(payload).eq("id",currentUser.id);
  document.getElementById("profileStatus").textContent=error?error.message:"Profile saved.";
}
async function loadDiscover(){
  const {data,error}=await supabase.from("profiles").select("id,display_name,country,bio,interested_in").neq("id",currentUser.id).limit(30);
  const box=document.getElementById("discoverList");
  if(error){box.innerHTML=`<p>${error.message}</p>`;return}
  if(!data?.length){box.innerHTML="<p style='color:var(--muted)'>No other members yet.</p>";return}
  box.innerHTML=data.map(p=>`<div class="profile-card"><b>${escapeHtml(p.display_name||"Lovebird member")}</b><div style="color:var(--muted);font-size:13px">${escapeHtml(p.country||"")}</div><p style="font-size:13px">${escapeHtml(p.bio||"New to Lovebird.")}</p><button class="btn" onclick="likeUser('${p.id}')">💗 Like</button></div>`).join("");
}
async function likeUser(target){
  const {error}=await supabase.from("likes").insert({liker_id:currentUser.id,liked_id:target});
  if(error && !String(error.message).toLowerCase().includes("duplicate")){toast(error.message);return}
  toast("Like sent 💗");loadDiscover();loadMatches();
}
async function loadMatches(){
  const {data,error}=await supabase.from("matches").select("id,user_a,user_b,created_at").or(`user_a.eq.${currentUser.id},user_b.eq.${currentUser.id}`).order("created_at",{ascending:false});
  const box=document.getElementById("matchesList");
  if(error){box.innerHTML=`<p>${error.message}</p>`;return}
  if(!data?.length){box.innerHTML="<p style='color:var(--muted)'>No matches yet. Keep discovering.</p>";return}
  const ids=data.map(m=>m.user_a===currentUser.id?m.user_b:m.user_a);
  const {data:profiles}=await supabase.from("profiles").select("id,display_name,country").in("id",ids);
  box.innerHTML=data.map(m=>{const id=m.user_a===currentUser.id?m.user_b:m.user_a;const p=(profiles||[]).find(x=>x.id===id)||{};return `<div class="profile-card"><b>${escapeHtml(p.display_name||"Match")}</b><div style="color:var(--muted);font-size:13px">${escapeHtml(p.country||"")}</div><button class="btn" onclick="openChat('${m.id}')">Message</button></div>`}).join("");
}
async function openChat(matchId){
  currentMatchId=matchId;
  const {data:match}=await supabase.from("matches").select("user_a,user_b").eq("id",matchId).single();
  if(!match)return;
  const other=match.user_a===currentUser.id?match.user_b:match.user_a;
  currentMatchId={id:matchId,other};
  await loadMessages();
  if(messageChannel) await supabase.removeChannel(messageChannel);
  messageChannel=supabase.channel("private-chat-"+matchId).on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:`match_id=eq.${matchId}`},()=>loadMessages()).subscribe();
}
async function loadMessages(){
  if(!currentMatchId)return;
  const {data,error}=await supabase.from("messages").select("id,sender_id,body,created_at").eq("match_id",currentMatchId.id).order("created_at",{ascending:true});
  const box=document.getElementById("chat");
  if(error){box.innerHTML=`<p>${error.message}</p>`;return}
  box.innerHTML=(data||[]).map(m=>`<div class="bubble ${m.sender_id===currentUser.id?"mine":""}">${escapeHtml(m.body)}</div>`).join("")||"<p style='color:var(--muted)'>No messages yet. Say hello.</p>";
  box.scrollTop=box.scrollHeight;
}
async function sendMessage(){
  if(!currentMatchId){toast("Choose a match first.");return}
  const input=document.getElementById("messageInput"), body=input.value.trim();
  if(!body)return;
  const {error}=await supabase.from("messages").insert({match_id:currentMatchId.id,sender_id:currentUser.id,body});
  if(error)toast(error.message);else{input.value="";loadMessages()}
}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;"}[c]))}

async function boot(){
  if(!configured){return}
  const {data}=await supabase.auth.getSession();
  if(data.session){currentUser=data.session.user;document.getElementById("publicNav").classList.add("hidden");document.getElementById("userNav").classList.remove("hidden");showApp()}
  supabase.auth.onAuthStateChange((_event,session)=>{currentUser=session?.user||null});
}
boot();
