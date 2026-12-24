const $ = id => document.getElementById(id);
let players = JSON.parse(localStorage.getItem("sheikhPlayers") || "null") || [{name:"محمد",score:0},{name:"منصف",score:0}];
let answer = "", hints = [], index = 0, lastWinner = "";
function save(){ localStorage.setItem("sheikhPlayers", JSON.stringify(players)); }
function show(name){ document.querySelectorAll(".screen").forEach(s=>s.classList.remove("active")); $(name).classList.add("active"); if(name==="players")renderPlayers(); if(name==="results")renderResults(); }
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>show(b.dataset.go)));
$("homeBtn").onclick=()=>show("home");
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function renderPlayers(){
  $("playersList").innerHTML="";
  players.forEach((p,i)=>{const d=document.createElement("div");d.className="player";d.innerHTML=`<strong>${escapeHtml(p.name)}</strong><span>★ ${p.score}</span><button class="del">حذف</button>`;d.querySelector("button").onclick=()=>{if(players.length<2)return alert("يجب أن يبقى لاعبان على الأقل.");players.splice(i,1);save();renderPlayers();};$("playersList").append(d);});
}
$("addPlayer").onclick=()=>{const n=$("playerName").value.trim();if(!n)return;if(players.some(p=>p.name===n))return alert("هذا اللاعب موجود بالفعل.");players.push({name:n,score:0});$("playerName").value="";save();renderPlayers();};
async function generateHints(){
  const n=$("answerInput").value.trim();
  if(!n)return alert("اكتب اسم الشخصية أولاً.");
  if(players.length<2)return alert("أضف لاعبين اثنين على الأقل قبل بدء الجولة.");
  const button=$("generate"), status=$("generateStatus");
  button.disabled=true; button.textContent="جارٍ إعداد التلميحات..."; status.textContent="يتصل بالذكاء الاصطناعي، قد يستغرق ذلك بضع ثوانٍ.";
  try{
    const response=await fetch("/.netlify/functions/generate-hints",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:n})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||`حدث خطأ (${response.status}).`);
    if(!Array.isArray(data.hints)||data.hints.length!==5||data.hints.some(h=>typeof h!=="string"||!h.trim()))throw new Error("وصلتنا تلميحات غير مكتملة. حاول مرة أخرى.");
    answer=n; hints=data.hints; index=0; lastWinner=""; renderRound(); status.textContent=""; show("round");
  }catch(err){status.textContent=err.message||"تعذر توليد التلميحات. تحقق من الاتصال وحاول مجدداً.";}
  finally{button.disabled=false;button.textContent="✧ توليد التلميحات";}
}
$("generate").onclick=generateHints;
function renderRound(){
  $("hintCount").textContent=`التلميح ${index+1} من 5`;$("points").textContent=`★ ${5-index} نقاط`;$("hintText").textContent=hints[index];$("dots").textContent=Array.from({length:5},(_,i)=>i<=index?"●":"○").join(" ");$("answerPlayers").innerHTML="";
  players.forEach(p=>{const b=document.createElement("button");b.textContent=p.name;b.onclick=()=>{p.score+=5-index;lastWinner=p.name;save();show("results");};$("answerPlayers").append(b);});
  $("nextHint").style.display=index===4?"none":"block";$("reveal").textContent="كشف الإجابة وإنهاء الجولة";
}
$("nextHint").onclick=()=>{if(index<4){index++;renderRound();}};
$("reveal").onclick=()=>{lastWinner="";show("results");};
function renderResults(){
  $("resultTitle").textContent=lastWinner?`أحسنت يا ${lastWinner}!`:"انتهت الجولة";$("correctAnswer").textContent=answer?`الإجابة الصحيحة: ${answer}`:"";$("leaderboard").innerHTML="";
  [...players].sort((a,b)=>b.score-a.score).forEach((p,i)=>{const d=document.createElement("div");d.className="rank";d.innerHTML=`<strong>${i+1}. ${escapeHtml(p.name)}</strong><span>★ ${p.score}</span>`;$("leaderboard").append(d);});
}
