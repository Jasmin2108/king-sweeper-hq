(function(){
"use strict";
const $=(id)=>document.getElementById(id);
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function link(href,text,cls){const a=el("a",cls,text);a.href=href;a.target="_blank";a.rel="noopener";return a;}
const nf=new Intl.NumberFormat("en-US");
function usd(n,d){if(n==null||isNaN(n))return "–";n=Number(n);if(Math.abs(n)>=1e9)return "$"+(n/1e9).toFixed(2)+"B";if(Math.abs(n)>=1e6)return "$"+(n/1e6).toFixed(2)+"M";if(Math.abs(n)>=1e3)return "$"+(n/1e3).toFixed(1)+"K";return "$"+n.toFixed(d==null?2:d);}
function price(p){p=Number(p);if(!p)return "–";if(p>=1)return "$"+p.toFixed(2);if(p>=0.01)return "$"+p.toFixed(4);return "$"+p.toPrecision(3);}
function pct(n){if(n==null||isNaN(n))return null;const s=el("span",n>=0?"pos":"neg",(n>=0?"+":"")+Number(n).toFixed(1)+"%");return s;}
function ago(t){if(!t)return "";const s=Math.max(1,(Date.now()-new Date(t).getTime())/1000);if(s<60)return Math.floor(s)+"s ago";if(s<3600)return Math.floor(s/60)+"m ago";if(s<86400)return Math.floor(s/3600)+"h ago";return Math.floor(s/86400)+"d ago";}
function short(a){return a.slice(0,4)+"…"+a.slice(-4);}
function img(src,alt){const i=el("img");i.src=src||"/img/pfp.jpg";i.alt=alt||"";i.loading="lazy";i.referrerPolicy="no-referrer";i.onerror=()=>{i.onerror=null;i.src="/img/pfp.jpg";};return i;}
function empty(box,msg){box.replaceChildren(el("span","muted",msg));}

/* ---------- wallet copy ---------- */
$("copy-wallet").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("wallet-addr").textContent);$("copy-wallet").textContent="Copied ✓";setTimeout(()=>$("copy-wallet").textContent="Copy",1500);}catch{}});

/* ---------- pump.fun profile ---------- */
function coinRow(c,extra){
  const r=el("div","row");r.appendChild(img(c.image,c.symbol));
  const m=el("div","meta");
  const t=el("div","t");t.appendChild(link("https://pump.fun/coin/"+c.mint,(c.name||short(c.mint))+(c.symbol?" ($"+c.symbol+")":"")));m.appendChild(t);
  m.appendChild(extra);r.appendChild(m);return r;
}
async function loadProfile(){
  try{
    const r=await fetch("/api/profile");const d=await r.json();if(!r.ok)throw new Error(d.error||r.status);
    const p=d.profile||{};
    const head=$("profile-head");head.replaceChildren();
    head.appendChild(img(p.image,"KING__"));
    const hb=el("div");hb.appendChild(el("div","nm","KING__ "+(p.followers!=null?"· "+nf.format(p.followers)+" followers on pump.fun":"")));
    hb.appendChild(el("div","muted",(p.bio||"")+(p.xUsername?" · X: @"+p.xUsername:"")));head.appendChild(hb);

    const pinBox=$("pinned");pinBox.replaceChildren();
    if(d.pinned){
      const x=d.pinned;const row=el("div","row pin");row.appendChild(img(null,"pin"));
      const m=el("div","meta");const t=el("div","t");t.appendChild(link("https://pump.fun/coin/"+x.mint,"📌 Pinned callout · "+short(x.mint)));m.appendChild(t);
      const s=el("div","s","PnL ");const pc=pct(x.pnlPct);if(pc)s.appendChild(pc);
      if(x.pnlUsd!=null)s.appendChild(document.createTextNode(" ("+usd(x.pnlUsd)+")"));
      if(x.maxMultiplier)s.appendChild(document.createTextNode(" · max "+Number(x.maxMultiplier).toFixed(1)+"x"));
      m.appendChild(s);if(x.thesis)m.appendChild(el("div","th",x.thesis));row.appendChild(m);pinBox.appendChild(row);
    }
    const cl=$("callout-list");cl.replaceChildren();
    if(!d.callouts||!d.callouts.length)empty(cl,"No public callouts found right now.");
    (d.callouts||[]).forEach(c=>{
      const s=el("div","s",ago(c.time)+" · called at "+usd(c.calledAtMcap)+" mcap");
      if(c.maxMultiplier){s.appendChild(el("span","pill","peak "+Number(c.maxMultiplier).toFixed(1)+"x"));}
      const wrap=el("div");wrap.appendChild(s);
      const pl=el("div","s","Position PnL ");const pc=pct(c.pnlPct);if(pc)pl.appendChild(pc);if(c.pnlUsd!=null)pl.appendChild(document.createTextNode(" ("+usd(c.pnlUsd)+")"));
      wrap.appendChild(pl);
      if(c.thesis)wrap.appendChild(el("div","th","“"+c.thesis+"”"));
      cl.appendChild(coinRow(c,wrap));
    });

    $("portfolio-stats").replaceChildren(
      ...[["Open positions value",usd(d.portfolio&&d.portfolio.openValueUsd)],["Positions tracked",String((d.portfolio&&d.portfolio.positionCount)||0)],["Coins created",String((d.created||[]).length)],["Callouts",String((d.callouts||[]).length)]]
      .map(([k,v])=>{const b=el("div","stat");b.appendChild(el("b",null,v));b.appendChild(el("span",null,k));return b;}));

    const h=$("holdings");h.replaceChildren();
    if(!d.holdings||!d.holdings.length)empty(h,"No holdings data.");
    (d.holdings||[]).forEach(c=>{
      const w=el("div");const s=el("div","s",usd(c.valueUsd)+" · mcap "+usd(c.marketCapUsd));if(c.spam)s.appendChild(el("span","pill","unverified"));w.appendChild(s);
      const pl=pct(c.pnlPct);if(pl){const q=el("div","s","PnL ");q.appendChild(pl);w.appendChild(q);}
      h.appendChild(coinRow(c,w));
    });
    const cr=$("created");cr.replaceChildren();
    if(!d.created||!d.created.length)empty(cr,"No created coins found.");
    (d.created||[]).forEach(c=>{
      const w=el("div");w.appendChild(el("div","s","created "+ago(c.createdAt)+(c.athMcap?" · ATH mcap "+usd(c.athMcap):"")));
      cr.appendChild(coinRow(c,w));
    });
    const ac=$("activity");ac.replaceChildren();
    if(!d.activity||!d.activity.length)empty(ac,"Activity unavailable right now.");
    (d.activity||[]).forEach(a=>{
      const r=el("div","row");const m=el("div","meta");const t=el("div","t");t.appendChild(link("https://solscan.io/tx/"+a.signature,short(a.signature)));
      m.appendChild(t);m.appendChild(el("div","s",(a.time?ago(a.time):"")+(a.ok?"":" · failed")));r.appendChild(m);ac.appendChild(r);
    });
    $("data-note").textContent=(d.stale?"⚠ Showing a saved snapshot (pump.fun API unreachable from the server). ":"")+"Updated "+ago(d.fetchedAt)+" · refreshes every minute · source: pump.fun public API + Solana RPC.";
  }catch(e){
    ["callout-list","holdings","created","activity"].forEach(id=>empty($(id),"Couldn't load pump.fun data ("+e.message+"). Retrying…"));
  }
}

/* ---------- charts ---------- */
let chartsBuilt=false;
async function loadCharts(){
  try{
    const r=await fetch("/api/coins");const d=await r.json();if(!r.ok)throw new Error(d.error||r.status);
    const grid=$("chart-grid");
    if(!chartsBuilt){grid.replaceChildren();
      d.coins.forEach((c,i)=>{
        const box=el("div","chart");box.id="chart-"+i;
        const head=el("div","chart-head");head.appendChild(img(c.image,c.symbol));
        const nm=el("div");nm.appendChild(el("div","nm",c.name?c.name+" ($"+c.symbol+")":short(c.mint)));nm.appendChild(el("div","muted",short(c.mint)));head.appendChild(nm);
        const px=el("div","px");px.appendChild(el("b",null,"–"));px.appendChild(el("span","muted",""));head.appendChild(px);box.appendChild(head);
        box.appendChild(el("div","facts"));
        if(c.pair){const f=document.createElement("iframe");f.src="https://dexscreener.com/solana/"+c.pair+"?embed=1&theme=dark&trades=0&info=0";f.title=(c.symbol||"coin")+" chart";f.loading="lazy";f.allow="clipboard-write";box.appendChild(f);}
        else box.appendChild(el("p","note","  No trading pair found yet for this coin."));
        const foot=el("div","chart-foot");foot.appendChild(link(c.pumpUrl,"Open on pump.fun","btn small primary"));
        if(c.url)foot.appendChild(link(c.url,"DexScreener","btn small"));
        foot.appendChild(link("https://solscan.io/token/"+c.mint,"Solscan","btn small"));box.appendChild(foot);grid.appendChild(box);
      });chartsBuilt=true;}
    d.coins.forEach((c,i)=>{
      const box=$("chart-"+i);if(!box)return;
      const px=box.querySelector(".px");px.firstChild.textContent=price(c.priceUsd);px.lastChild.replaceChildren();
      const ch=c.change&&pct(c.change.h24);if(ch){px.lastChild.appendChild(ch);px.lastChild.appendChild(document.createTextNode(" 24h"));}
      const f=box.querySelector(".facts");f.replaceChildren();
      [["MCap",usd(c.marketCap)],["Liq",usd(c.liquidityUsd)],["Vol 24h",usd(c.volume24h)],["Txns 24h",c.txns24h?nf.format(c.txns24h.buys)+" buys / "+nf.format(c.txns24h.sells)+" sells":"–"]]
        .forEach(([k,v])=>{const s=el("span",null,k+" ");s.appendChild(el("b",null,v));f.appendChild(s);});
    });
  }catch(e){if(!chartsBuilt)empty($("chart-grid"),"Couldn't load chart data ("+e.message+"). Retrying…");}
}

/* ---------- chat ---------- */
const nickEl=$("nick"),msgEl=$("msg"),box=$("messages"),status=$("chat-status");
nickEl.value=localStorage.getItem("king_nick")||"";
let myNick="";
function addMsg(m){
  const near=box.scrollHeight-box.scrollTop-box.clientHeight<80;
  const d=el("div","m"+(m.nick===myNick?" me":""));
  d.appendChild(el("span","n",m.nick));
  d.appendChild(el("span","tm",new Date(m.ts).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})));
  d.appendChild(document.createElement("br"));d.appendChild(document.createTextNode(m.text));
  box.appendChild(d);while(box.children.length>200)box.removeChild(box.firstChild);
  if(near||m.nick===myNick)box.scrollTop=box.scrollHeight;
}
const socket=io({transports:["websocket","polling"]});
socket.on("connect",()=>{status.textContent="Connected · be nice, no spam. Messages are public and only the last 200 are kept.";});
socket.on("disconnect",()=>{status.textContent="Disconnected — reconnecting…";});
socket.on("connect_error",(e)=>{status.textContent="Chat connection problem: "+e.message;});
socket.on("history",(h)=>{box.replaceChildren();h.forEach(addMsg);box.scrollTop=box.scrollHeight;});
socket.on("chat",addMsg);
socket.on("online",(n)=>{$("online").textContent=n+" online";});
$("chat-form").addEventListener("submit",(e)=>{
  e.preventDefault();myNick=nickEl.value.trim();localStorage.setItem("king_nick",myNick);
  const text=msgEl.value;if(!text.trim())return;
  socket.emit("chat",{nick:myNick,text},(res)=>{if(res&&res.ok){msgEl.value="";status.textContent="Sent ✓";}else status.textContent="⚠ "+((res&&res.error)||"Could not send");});
});

loadProfile();loadCharts();
setInterval(loadProfile,60000);setInterval(loadCharts,20000);
})();
