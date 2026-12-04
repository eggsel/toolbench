// Toolbench Supply: hardware e-commerce app (Supabase)
const $=s=>document.querySelector(s),
money=n=>'₱'+Number(n).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2}),
esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
ST=['pending','processing','shipped','delivered','cancelled'];
let sb,user=null,role='customer',cart=JSON.parse(localStorage.getItem('cart')||'[]'),cats=[],prods=[],ap=[];
const toast=m=>{const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,2800)};
const cfg=()=>{const c=window.SB_CONFIG,d=window.CONFIG;if(c&&c.url&&c.key)return{u:c.url,k:c.key};if(d&&d.SUPABASE_URL&&d.SUPABASE_ANON_KEY)return{u:d.SUPABASE_URL,k:d.SUPABASE_ANON_KEY};return JSON.parse(localStorage.getItem('sbcfg')||'null')};

function setup(){$('#app').innerHTML=`<form class="form narrow" onsubmit="return saveCfg(event)"><h2>Connect your Supabase project</h2>
<p class="mut">1. Run <b>schema.sql</b> in the Supabase SQL Editor.<br>2. Paste the Project URL and anon public key (Project Settings → API).</p>
<input id="su" placeholder="https://xxxx.supabase.co" required><input id="sk" placeholder="anon public key" required><button>Save and open the store</button></form>`;nav()}
window.saveCfg=e=>{e.preventDefault();localStorage.setItem('sbcfg',JSON.stringify({u:$('#su').value.trim(),k:$('#sk').value.trim()}));location.reload();return false};

async function init(){
  const c=cfg();if(!c)return setup();
  sb=supabase.createClient(c.u,c.k);cats=(await sb.from('categories').select('*').order('name')).data||[];catbar();chatInit();
  const{data:{session}}=await sb.auth.getSession();await setUser(session?.user);
  sb.auth.onAuthStateChange((_e,s)=>{if((s?.user?.id||null)!==(user?.id||null))setTimeout(()=>setUser(s?.user).then(route),0)});
  addEventListener('hashchange',route);route();
}
async function setUser(u){user=u||null;role='customer';
  if(u){const{data}=await sb.from('profiles').select('role').eq('id',u.id).maybeSingle();role=data?.role||'customer'}nav()}
function nav(){if($('#util'))$('#util').innerHTML=user?'Signed in as <b>'+esc(user.email)+'</b>':'Browsing as a guest. <a href="#login">Sign in</a> to place an order.';$('#nav').innerHTML=`<a href="#">Shop</a>`+(user?`<a href="#orders">My orders</a>`:'')+(ACC[role]?`<a href="#admin">Admin</a>`:'')
 +`<a href="#cart">🛒 Cart (${cart.reduce((a,i)=>a+i.q,0)})</a>`+(user?`<a href="#" onclick="sb.auth.signOut();return false">Sign out</a>`:`<a class="pill" href="#login">Sign in</a>`)}

async function route(){
  const[a,b]=(location.hash.slice(1)||'shop').split('/');
  $('#app').innerHTML='<p class="mut">Loading…</p>';
  try{
    if(a==='admin'){if(!ACC[role])return $('#app').innerHTML='<h2>Admin only</h2><p class="mut">Sign in with an admin account to manage the store.</p>';
      const m={dash,products:adminProducts,orders:adminOrders,components,procure,planning,deliveries,users},k=ACC[role].includes(b)?b:ACC[role][0];await m[k]()}
    else if((a==='orders')&&!user){location.hash='login'}
    else await({shop,cat:shop,search:shop,cart:cartView,login,orders:myOrders}[a]||shop)();
  }catch(e){$('#app').innerHTML=`<p class="err">${esc(e.message)}</p>`}
}

/* ---------- customer ---------- */
let F={q:'',c:'',s:'name'};
async function shop(){
  const[a,b]=(location.hash.slice(1)||'shop').split('/'),qv=a==='search'?decodeURIComponent(b||''):'',cv=a==='cat'?b:'';
  await loadVars();const p=await sb.from('products').select('*').eq('active',true).order('name');
  if(p.error)throw p.error;prods=p.data||[];F={q:qv.toLowerCase(),c:cv||'',s:'name',b:''};const bs=[...new Set(prods.map(x=>x.brand).filter(Boolean))].sort();
  const cn=cats.find(x=>x.id==cv)?.name;if($('#hq'))$('#hq').value=qv;
  $('#app').innerHTML=(!qv&&!cv?`<section class="hero"><div><h1>Get the job done right.</h1><p>Tools, parts and hardware delivered to your door. Browse freely, and sign in when you are ready to order.</p><a class="btn" href="#cat/${cats[0]?.id||''}">Shop now</a></div><div class="hero-ic">🔨</div></section><div class="perks"><span>🚚 Delivery to your door</span><span>💵 Pay on delivery</span><span>✅ Quality tools and parts</span></div><div class="tiles">${cats.map(x=>`<a href="#cat/${x.id}">${esc(x.name)}</a>`).join('')}</div>`:'')
  +`<div class="row top"><h2>${qv?'Results for “'+esc(qv)+'”':cn?esc(cn):'All products'}</h2><label class="mut">Brand <select onchange="F.b=this.value;draw()"><option value="">All brands</option>${bs.map(b=>`<option>${esc(b)}</option>`).join('')}</select></label> <label class="mut">Sort <select onchange="F.s=this.value;draw()"><option value="name">Name</option><option value="lo">Price: low to high</option><option value="hi">Price: high to low</option></select></label></div>${canEdit()?'<p class="staffbar">👷 Staff view: tap ✏️ Edit on any product to change its details or photo. '+B('+ Add product','editProd()','')+'</p>':''}<p class="mut" id="cnt"></p><div id="grid" class="grid"></div>`;draw()}
window.draw=()=>{const r=prods.filter(p=>(!F.q||(p.name+' '+(p.description||'')).toLowerCase().includes(F.q))&&(!F.c||p.category_id==F.c)&&(!F.b||p.brand==F.b));
  r.sort(F.s==='lo'?(a,b)=>a.price-b.price:F.s==='hi'?(a,b)=>b.price-a.price:(a,b)=>a.name.localeCompare(b.name));
  $('#cnt').textContent=r.length+(r.length==1?' product':' products');
  $('#grid').innerHTML=r.map(p=>`<div class="card pcard" onclick="cardClick(event,${p.id})"><div class="img" title="Click to view details">${p.image_url?`<img src="${esc(p.image_url)}" alt="">`:'🔧'}</div><span class="cat">${esc(cats.find(c=>c.id==p.category_id)?.name)}</span>${p.brand?`<span class="brand">${esc(p.brand)}</span>`:''}<h3 class="lnk">${esc(p.name)}</h3><p class="mut">${esc(p.description)}</p>${vsel(p,'v')}<span class="tag ${p.stock<=0?'bad':p.stock<=p.reorder_level?'warn':'ok'}">${p.stock<=0?'Out of stock':p.stock<=p.reorder_level?'Only '+p.stock+' left':'In stock'}</span><button ${p.stock<=0?'disabled':''} onclick="addSel(${p.id},'v')">Add to cart</button><button class="buy" ${p.stock<=0?'disabled':''} onclick="buyNow(${p.id},'v')">Buy now</button>${famOf(p).length>1?`<button class="alt" onclick="compare(${p.id})">⚖️ Compare brands (${famOf(p).length})</button>`:''}${canEdit()?`<button class="alt" onclick="editProd(${p.id})">✏️ Edit</button>`:''}</div>`).join('')||'<p class="mut">No products match.</p>'};
window.hs=e=>{e.preventDefault();const v=$('#hq').value.trim();location.hash=v?'search/'+encodeURIComponent(v):'';return false};
function catbar(){if(!$('#cats'))return;$('#cats').innerHTML='<a href="#">All products</a>'+cats.map(x=>`<a href="#cat/${x.id}">${esc(x.name)}</a>`).join('')}
const saveCart=()=>{localStorage.setItem('cart',JSON.stringify(cart));nav()};
window.add=id=>{const i=cart.find(x=>x.id==id);i?i.q++:cart.push({id,q:1});saveCart();toast('Added to cart')};
window.qty=(id,v)=>{const i=cart.find(x=>x.id==id);const pr=prods.find(p=>p.id==id);i.q=Math.min(Math.max(1,parseInt(v)||1),pr?pr.stock:999);saveCart();cartView()};
window.rm=id=>{cart=cart.filter(x=>x.id!=id);saveCart();cartView()};
async function cartView(){await loadVars();
  if(!prods.length)prods=(await sb.from('products').select('*').eq('active',true)).data||[];
  const rows=cartRows(),sel=rows.filter(r=>r.s!==false),total=sel.reduce((a,r)=>a+r.q*r.p.price,0);
  $('#app').innerHTML='<h2>Your cart</h2>'+(rows.length?`<p class="mut">Tick the items you want to buy now. Unticked items stay in your cart for later.</p><div class="wrap"><table><tr><th><input type="checkbox" ${sel.length==rows.length?'checked':''} onchange="selAll(this.checked)" aria-label="Select all"><th>Product<th>Price<th>Qty<th>Subtotal<th></tr>${rows.map(r=>`<tr><td><input type="checkbox" ${r.s!==false?'checked':''} onchange="togSel('${r.k}',this.checked)" aria-label="Select this item"><td>${esc(r.p.name)}<td>${money(r.p.price)}<td><input type="number" min="1" max="${r.p.stock}" value="${r.q}" style="width:70px" onchange="qty2('${r.k}',this.value)"><td>${money(r.q*r.p.price)}<td><button class="alt" onclick="rm2('${r.k}')">Remove</button></tr>`).join('')}</table></div><p class="tot" id="tot" data-sub="${total}">Total: ${money(total)}</p>`+
   (user?`${checkoutForm()}`:'<div class="notice"><b>Sign in to place your order</b><p class="mut">You can keep browsing. Your cart is saved on this device.</p><a class="btn" href="#login" onclick="nx()">Sign in / Register to check out</a></div>'):'<p class="mut">Your cart is empty. <a href="#">Browse products</a></p>');if($('#dm')){dmChange();addrInit()}}

function login(){$('#app').innerHTML=`<form class="form narrow" onsubmit="return signin(event)"><h2>Sign in or register</h2><input id="fn" placeholder="Full name (register only)"><input id="em" type="email" placeholder="Email" required><input id="pw" type="password" placeholder="Password, 6+ characters" minlength="6" required><div class="row"><button>Sign in</button><button type="button" class="alt" onclick="signup()">Register</button></div>${cfg()&&(window.SB_CONFIG?.url||window.CONFIG?.SUPABASE_URL)?'':`<button type="button" class="alt" onclick="localStorage.removeItem('sbcfg');location.reload()">Change Supabase project</button>`}</form>`}
window.signin=async e=>{e.preventDefault();const{error}=await sb.auth.signInWithPassword({email:$('#em').value,password:$('#pw').value});if(error)return toast(error.message);const n=sessionStorage.getItem('next')||'';sessionStorage.removeItem('next');location.hash=n;return false};
window.signup=async()=>{const{error}=await sb.auth.signUp({email:$('#em').value,password:$('#pw').value,options:{data:{full_name:$('#fn').value}}});toast(error?error.message:'Registered. Confirm your email if required, then sign in.')};
async function myOrders(){
  const{data,error}=await sb.from('orders').select('*,order_items(qty,variant_label,products(name))').eq('user_id',user.id).order('created_at',{ascending:false});if(error)throw error;
  $('#app').innerHTML='<h2>My orders</h2><div class="grid">'+(data.map(o=>`<div class="card"><div class="row"><b>Order #${o.id}</b><span class="tag">${o.status}</span></div><p>${o.order_items.map(i=>i.qty+' × '+esc(i.products?.name)+(i.variant_label?' ('+esc(i.variant_label)+')':'')).join('<br>')}</p><div class="row"><span class="mut">${new Date(o.created_at).toLocaleDateString()}</span><b>${money(o.total)}</b></div>${o.status==='pending'?`<button class="alt" onclick="cancelO(${o.id})">Cancel order</button>`:''}</div>`).join('')||'<p class="mut">No orders yet.</p>')+'</div>'}

window.cancelO=async id=>{if(!confirm('Cancel this order?'))return;const{error}=await sb.rpc('cancel_my_order',{p_id:id});toast(error?error.message:'Order cancelled');myOrders()};

/* ---------- admin ---------- */
const shell=(t,h)=>{$('#app').innerHTML=`<div class="tabs">${ACC[role].map(k=>[k,TABS[k]]).map(x=>`<a class="${x[0]==t?'on':''}" href="#admin/${x[0]}">${x[1]}</a>`).join('')}<input id="aq" class="aq" type="search" placeholder="🔍 Search this page…" oninput="aFilter()"></div>`+h};
async function dash(){
  const[o,p,it]=await Promise.all([sb.from('orders').select('total,status'),sb.from('products').select('*').order('stock'),sb.from('order_items').select('qty,products(name)')]);
  const orders=o.data||[],low=(p.data||[]).filter(x=>x.active&&x.stock<=x.reorder_level),rev=orders.filter(x=>x.status!='cancelled').reduce((a,x)=>a+Number(x.total),0),st={},top={};
  orders.forEach(x=>st[x.status]=(st[x.status]||0)+1);(it.data||[]).forEach(i=>{const n=i.products?.name;top[n]=(top[n]||0)+i.qty});
  const tp=Object.entries(top).sort((a,b)=>b[1]-a[1]).slice(0,6),mx=tp[0]?.[1]||1;
  shell('dash',`<div class="kpis">${[['Revenue',money(rev)],['Orders',orders.length],['Pending orders',st.pending||0],['Items to reorder',low.length]].map(k=>`<div class="kpi"><span>${k[0]}</span><b>${k[1]}</b></div>`).join('')}</div>
  <div class="two"><div class="card"><h3>Best sellers (units)</h3>${tp.map(([n,q])=>`<div class="bar2"><span>${esc(n)}</span><i style="width:${q/mx*100}%"></i><em>${q}</em></div>`).join('')||'<p class="mut">No sales yet.</p>'}</div>
  <div class="card"><h3>Delivery status</h3>${ST.map(s=>`<div class="row"><span>${s}</span><b>${st[s]||0}</b></div>`).join('')}</div></div>
  ${await extra()}<div class="card"><h3>Finished-goods reorder alerts</h3>${low.length?`<div class="wrap"><table><tr><th>Item<th>In stock<th>Reorder level</tr>${low.map(x=>`<tr class="low"><td>${esc(x.name)}<td>${x.stock}<td>${x.reorder_level}</tr>`).join('')}</table></div>`:'<p class="mut">All stock is above reorder level.</p>'}</div>`)}
async function adminProducts(){
  const[p,c]=await Promise.all([sb.from('products').select('*,categories(name)').order('name'),sb.from('categories').select('*').order('name')]);
  if(p.error)throw p.error;ap=p.data;cats=c.data||[];
  shell('products',`<div class="row"><h2>Products & stock</h2><span><button class="alt" onclick="addCat()">New category</button> <button onclick="editP()">New product</button></span></div><div class="wrap"><table><tr><th>Name<th>Category<th>Price<th>Stock<th>Reorder at<th>Listed<th></tr>${ap.map(x=>`<tr class="${x.stock<=x.reorder_level?'low':''}"><td>${esc(x.name)}<td>${esc(x.categories?.name)}<td>${money(x.price)}<td>${x.stock}<td>${x.reorder_level}<td>${x.active?'Yes':'No'}<td><button class="alt" onclick="restock(${x.id})">+ Stock</button> <button class="alt" onclick="editP(${x.id})">Edit</button> <button class="alt" onclick="delP(${x.id})">Delete</button></tr>`).join('')}</table></div><dialog id="dlg"></dialog>`)}
window.editP=id=>{const x=ap.find(p=>p.id==id)||{name:'',description:'',price:0,stock:0,reorder_level:10,image_url:'',active:true,category_id:cats[0]?.id};
  $('#dlg').innerHTML=`<form class="form" onsubmit="return saveP(event,${id||0})"><h3>${id?'Edit product':'New product'}</h3><input id="pn" value="${esc(x.name)}" placeholder="Name" required><textarea id="pd" placeholder="Description">${esc(x.description)}</textarea><select id="pc">${cats.map(c=>`<option value="${c.id}" ${c.id==x.category_id?'selected':''}>${esc(c.name)}</option>`).join('')}</select>
  <label>Price (₱)<input id="pp" type="number" step="0.01" min="0" value="${x.price}" required></label><label>Stock on hand<input id="ps" type="number" min="0" value="${x.stock}" required></label><label>Reorder level<input id="pr" type="number" min="0" value="${x.reorder_level}" required></label><input id="pi" value="${esc(x.image_url)}" placeholder="Image URL (optional)"><label><input id="pa" type="checkbox" ${x.active?'checked':''} style="flex:none"> Show in store</label>
  <div class="row"><button>Save product</button><button type="button" class="alt" onclick="$('#dlg').close()">Cancel</button></div></form>`;$('#dlg').showModal()};
window.saveP=async(e,id)=>{e.preventDefault();
  const o={name:$('#pn').value,description:$('#pd').value,category_id:+$('#pc').value,price:+$('#pp').value,stock:+$('#ps').value,reorder_level:+$('#pr').value,image_url:$('#pi').value||null,active:$('#pa').checked};
  const{error}=id?await sb.from('products').update(o).eq('id',id):await sb.from('products').insert(o);
  if(error)return toast(error.message);toast('Product saved');adminProducts();return false};
window.delP=async id=>{if(!confirm('Delete this product?'))return;const{error}=await sb.from('products').delete().eq('id',id);
  toast(error?'Cannot delete a product with orders. Untick "Show in store" instead.':'Product deleted');adminProducts()};
window.restock=async id=>{const x=ap.find(p=>p.id==id),n=parseInt(prompt('Units received for '+x.name+'?'));if(!n||n<1)return;const{error}=await sb.from('products').update({stock:x.stock+n}).eq('id',id);toast(error?error.message:'Stock updated');adminProducts()};
window.addCat=async()=>{const n=(prompt('Category name')||'').trim();if(!n)return;const{error}=await sb.from('categories').insert({name:n});toast(error?error.message:'Category added');adminProducts()};
async function adminOrders(){
  const{data,error}=await sb.from('orders').select('*,order_items(qty,variant_label,products(name))').order('created_at',{ascending:false});if(error)throw error;
  shell('orders',`<h2>Orders & deliveries</h2><div class="wrap"><table><tr><th>#<th>Customer<th>Deliver to<th>Items<th>Total<th>Status</tr>${data.map(o=>`<tr><td>${o.id}<td>${esc(o.customer_name)}<br><small>${esc(o.phone)}</small><td>${esc(o.address)}<br><small>${esc([o.barangay,o.city,o.province].filter(Boolean).join(', '))} · ${esc(o.delivery_method||'')} · ${esc(o.delivery_date||'')} ${esc(o.delivery_slot||'')} · ${esc(o.payment_method||'')}${o.notes?'<br>Note: '+esc(o.notes):''}</small><td>${o.order_items.map(i=>i.qty+' × '+esc(i.products?.name)+(i.variant_label?' ('+esc(i.variant_label)+')':'')).join('<br>')}<td>${money(o.total)}<br><small>${esc(o.payment_status||'')}${o.payment_ref?' · Ref '+esc(o.payment_ref):''}</small><br><select onchange="setPay(${o.id},this.value)">${['unpaid','for_verification','paid'].map(s=>`<option ${s==o.payment_status?'selected':''}>${s}</option>`).join('')}</select><td><select onchange="setSt(${o.id},this.value)">${ST.map(s=>`<option ${s==o.status?'selected':''}>${s}</option>`).join('')}</select></tr>`).join('')||'<tr><td colspan="6">No orders yet.</tr>'}</table></div>`)}
window.setSt=async(id,s)=>{const{error}=await sb.from('orders').update({status:s}).eq('id',id);toast(error?error.message:'Status updated')};
/* ---------- supply chain (staff) ---------- */
const TABS={dash:'Dashboard',products:'Products & stock',orders:'Orders',components:'Components & BOM',procure:'Procurement',planning:'Forecast & production',deliveries:'Deliveries',users:'Users'};
const ACC={admin:Object.keys(TABS),supply_chain:['dash','products','components','planning'],procurement:['dash','components','procure'],planner:['dash','planning'],inventory:['dash','products','components'],logistics:['dash','orders','deliveries'],manager:['dash']};
const T=(h,r)=>`<div class="wrap"><table><tr>${h.map(x=>`<th>${x}`).join('')}</tr>${r.map(c=>`<tr>${c.map(x=>`<td>${x??''}`).join('')}</tr>`).join('')||`<tr><td colspan="${h.length}">Nothing yet.</tr>`}</table></div>`,
opt=(a,f)=>a.map(x=>[x.id,f(x)]),
H=(t,b)=>`<div class="row top"><h2>${t}</h2><span>${b||''}</span></div>`,
B=(l,f,c='alt')=>`<button class="${c}" onclick="${f}">${l}</button>`,
ok=async(p,m)=>{const{error}=await p;toast(error?error.message:m||'Saved');if(!error)route()},
modal=(t,f,cb)=>{let d=$('#md');if(!d){d=document.createElement('dialog');d.id='md';document.body.append(d)}
 d.innerHTML=`<form class="form"><h3>${t}</h3>${f.map(([k,l,ty,o])=>`<label>${l}${ty=='select'?`<select name="${k}">${o.map(x=>`<option value="${x[0]}">${esc(x[1])}</option>`).join('')}</select>`:`<input name="${k}" type="${ty||'text'}" step="any" required>`}</label>`).join('')}<div class="row"><button>Save</button><button type="button" class="alt" onclick="this.closest('dialog').close()">Cancel</button></div></form>`;
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const{error}=await cb(Object.fromEntries(new FormData(e.target)));if(error)return toast(error.message);d.close();toast('Saved');route()};d.showModal();return d};
let CP=[],SU=[],PR=[],CR=[],OR=[];

async function extra(){AIH.length=0;
  const[c,po,d,od]=await Promise.all([sb.from('components').select('*,suppliers(lead_time_days)'),sb.from('purchase_orders').select('id').in('status',['draft','sent']),sb.from('deliveries').select('*'),sb.from('orders').select('total,status,created_at').gte('created_at',new Date(Date.now()-56*864e5).toISOString())]);
  const low=(c.data||[]).filter(x=>x.stock<=x.reorder_level),dd=d.data||[],fin=dd.filter(x=>x.status=='delivered'),
  on=fin.filter(x=>x.delivered_on&&new Date(x.delivered_on)<=new Date(new Date(x.ship_date).getTime()+x.transit_days*864e5)).length,cost=dd.reduce((a,x)=>a+Number(x.cost),0);
  const wk=Array(8).fill(0);(od.data||[]).forEach(o=>{if(o.status=='cancelled')return;const k=7-Math.floor((Date.now()-new Date(o.created_at))/6048e5);if(k>=0&&k<8)wk[k]+=Number(o.total)});const mx=Math.max(...wk,1);
  return `<div class="kpis">${[['Low-stock components',low.length],['Pending POs',po.data?.length||0],['On-time deliveries',fin.length?Math.round(on/fin.length*100)+'%':'n/a'],['Delivery cost',money(cost)]].map(k=>`<div class="kpi"><span>${k[0]}</span><b>${k[1]}</b></div>`).join('')}</div>
  <div class="two"><div class="card"><h3>Revenue, last 8 weeks</h3><div class="spark">${wk.map((v,i)=>`<div title="${money(v)}"><i style="height:${v/mx*100}%"></i><small>W${i+1}</small></div>`).join('')}</div></div><div class="card"><div class="row"><h3>✨ AI insights</h3>${B('Analyze','insights()','')}</div><div id="aibox" class="mut">Click Analyze for an AI summary, or ask your own question below.</div><div class="chips">${['What should I reorder first?','Which products and brands sell best?','How are deliveries performing?'].map(q=>`<button class="alt" type="button" onclick="$('#aiq').value=this.textContent;$('#aiform').requestSubmit()">${q}</button>`).join('')}</div><div id="aichat" class="aichat"></div><form id="aiform" class="aiform" onsubmit="return aiAsk(event)"><input id="aiq" placeholder="Ask the AI about your data…" autocomplete="off" required><button>Ask</button></form></div></div>
  <div class="card"><div class="row"><h3>Component reorder alerts</h3>${B('Export inventory (CSV)','exp()')}</div>${T(['Component','In stock','Reorder at','Lead time'],low.map(x=>[esc(x.name),x.stock,x.reorder_level,(x.suppliers?.lead_time_days??'-')+' days']))}</div>`}
window.exp=async()=>{const[p,c]=await Promise.all([sb.from('products').select('name,stock,reorder_level'),sb.from('components').select('name,stock,reorder_level')]);
  const r=[['type','name','stock','reorder_level'],...(p.data||[]).map(x=>['product',x.name,x.stock,x.reorder_level]),...(c.data||[]).map(x=>['component',x.name,x.stock,x.reorder_level])];
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([r.map(x=>x.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n')],{type:'text/csv'}));a.download='inventory.csv';a.click()};

async function components(){
  const[c,s,p,b]=await Promise.all([sb.from('components').select('*,suppliers(name,lead_time_days)').order('name'),sb.from('suppliers').select('*').order('name'),sb.from('products').select('id,name').order('name'),sb.from('bom').select('*,products(name),components(name)').order('product_id')]);
  if(c.error)throw c.error;CP=c.data;SU=s.data||[];PR=p.data||[];
  shell('components',H('Components',B('New component','newComp()',''))+T(['Component','Supplier','In stock','Reorder at','Lead time','Unit cost',''],CP.map(x=>[esc(x.name),esc(x.suppliers?.name),x.stock,x.reorder_level,(x.suppliers?.lead_time_days??'-')+' days',money(x.unit_cost),B('Stock move',`mv('component',${x.id})`)]))
  +H('Bill of materials',B('Add BOM line','newBom()',''))+T(['Product','Component','Qty per unit',''],(b.data||[]).map(x=>[esc(x.products?.name),esc(x.components?.name),x.qty_required,B('Remove',`ok(sb.from('bom').delete().eq('id',${x.id}),'Removed')`)])))}
window.newComp=()=>modal('New component',[['name','Name'],['supplier_id','Supplier','select',opt(SU,x=>x.name)],['stock','Stock on hand','number'],['reorder_level','Reorder level','number'],['unit_cost','Unit cost (₱)','number']],v=>sb.from('components').insert(v));
window.mv=(k,id)=>modal('Stock movement',[['t','Type','select',[['receipt','Receipt (+)'],['issue','Issue (−)'],['adjustment','Adjustment (+ or −)']]],['q','Quantity','number']],v=>sb.rpc('stock_move',{p_kind:k,p_id:id,p_type:v.t,p_qty:+v.q}));
window.newBom=()=>modal('BOM line',[['product_id','Product','select',opt(PR,x=>x.name)],['component_id','Component','select',opt(CP,x=>x.name)],['qty_required','Qty per unit','number']],v=>sb.from('bom').insert(v));

async function procure(){
  const[c,pl,b,po,s]=await Promise.all([sb.from('components').select('*,suppliers(name,lead_time_days)').order('name'),sb.from('production_plan').select('*').neq('status','done'),sb.from('bom').select('*'),sb.from('purchase_orders').select('*,suppliers(name),po_items(qty,components(name))').order('id',{ascending:false}),sb.from('suppliers').select('*').order('name')]);
  if(c.error)throw c.error;CP=c.data;SU=s.data||[];const need={},due={};
  (pl.data||[]).forEach(p=>(b.data||[]).filter(x=>x.product_id==p.product_id).forEach(x=>{need[x.component_id]=(need[x.component_id]||0)+x.qty_required*p.target_qty;if(!due[x.component_id]||p.start_date<due[x.component_id])due[x.component_id]=p.start_date}));
  const rec=CP.map(x=>{const n=need[x.id]||0,lt=x.suppliers?.lead_time_days||0;return{...x,n,lt,qty:Math.max(0,n+x.reorder_level-x.stock),d:due[x.id]?new Date(new Date(due[x.id]).getTime()-lt*864e5).toISOString().slice(0,10):'—'}}).filter(x=>x.qty>0);
  shell('procure',H('Reorder recommendations',B('New purchase order','newPO()',''))+'<p class="mut">Suggested quantity = needed for planned production + reorder level − stock. Order-by date = production start − supplier lead time.</p>'
  +T(['Component','In stock','Needed for plans','Lead time','Order by','Suggested qty',''],rec.map(x=>[esc(x.name),x.stock,x.n,x.lt+' days',x.d,x.qty,B('Create PO',`quickPO(${x.id},${x.qty})`,'')]))
  +H('Purchase orders')+T(['PO','Supplier','Ordered','Expected','Status','Items',''],(po.data||[]).map(x=>[x.id,esc(x.suppliers?.name),x.order_date,x.expected_date,x.status,(x.po_items||[]).map(i=>i.qty+' × '+esc(i.components?.name)).join('<br>'),['draft','sent'].includes(x.status)?(x.status=='draft'?B('Send',`ok(sb.from('purchase_orders').update({status:'sent'}).eq('id',${x.id}),'PO sent')`)+' ':'')+B('Receive',`ok(sb.rpc('receive_po',{p_id:${x.id}}),'Stock received')`)+' '+B('Cancel',`ok(sb.from('purchase_orders').update({status:'cancelled'}).eq('id',${x.id}),'PO cancelled')`):'']))
  +H('Suppliers',B('New supplier','newSup()',''))+T(['Supplier','Contact','Lead time'],SU.map(x=>[esc(x.name),esc(x.contact),x.lead_time_days+' days'])))}
window.quickPO=async(id,q)=>{const x=CP.find(c=>c.id==id);if(!x.supplier_id)return toast('Give this component a supplier first');
  const{data,error}=await sb.from('purchase_orders').insert({supplier_id:x.supplier_id,user_id:user.id,expected_date:new Date(Date.now()+(x.suppliers?.lead_time_days||0)*864e5).toISOString().slice(0,10)}).select('id').single();
  if(error)return toast(error.message);ok(sb.from('po_items').insert({po_id:data.id,component_id:id,qty:q,unit_cost:x.unit_cost}),'Purchase order created')};
window.newPO=()=>modal('New purchase order',[['c','Component','select',opt(CP,x=>x.name)],['q','Quantity','number']],async v=>{await quickPO(+v.c,+v.q);return{}});
window.newSup=()=>modal('New supplier',[['name','Name'],['contact','Contact'],['lead_time_days','Lead time (days)','number']],v=>sb.from('suppliers').insert(v));

async function planning(){
  const[f,p,pl,oi]=await Promise.all([sb.from('demand_forecast').select('*,products(name,stock)').order('period',{ascending:false}),sb.from('products').select('id,name,stock').eq('active',true).order('name'),sb.from('production_plan').select('*,products(name)').order('id',{ascending:false}),sb.from('order_items').select('qty,product_id,orders!inner(status)').in('orders.status',['pending','processing'])]);
  if(f.error)throw f.error;PR=p.data||[];const per=f.data[0]?.period,open={};(oi.data||[]).forEach(x=>open[x.product_id]=(open[x.product_id]||0)+x.qty);
  shell('planning',H('Demand forecast'+(per?' for '+per:''),B('Generate forecast',`ok(sb.rpc('generate_forecast'),'Forecast updated')`,''))+'<p class="mut">3-month moving average of non-cancelled orders.</p>'
  +T(['Product','Forecast','In stock','Active orders','Suggested production',''],f.data.filter(x=>x.period==per).map(x=>{const s=Math.max(0,x.forecast_qty+(open[x.product_id]||0)-x.products.stock);return[esc(x.products.name),x.forecast_qty,x.products.stock,open[x.product_id]||0,s,s?B('Plan it',`newPlan(${x.product_id},${s})`):'']}))
  +H('Production plans',B('New plan','newPlan()',''))+T(['Product','Target','Capacity','Holding cost','Start','End','Status',''],pl.data.map(x=>[esc(x.products?.name),x.target_qty+(x.capacity_qty&&x.target_qty>x.capacity_qty?' ⚠ over capacity':''),x.capacity_qty??'',money(x.target_qty*x.carrying_cost),x.start_date,x.end_date,x.status,x.status=='done'?'':B('Complete',`ok(sb.rpc('complete_production',{p_id:${x.id}}),'Production completed')`)])))}
window.newPlan=(pid,q)=>{const d=modal('Production plan',[['product_id','Product','select',opt(PR,x=>x.name)],['target_qty','Target quantity','number'],['capacity_qty','Factory capacity (units)','number'],['carrying_cost','Carrying cost per unit (₱)','number'],['start_date','Start','date'],['end_date','End','date']],v=>sb.from('production_plan').insert(v));
  if(pid){d.querySelector('[name=product_id]').value=pid;d.querySelector('[name=target_qty]').value=q}};

async function deliveries(){
  const[d,c,o]=await Promise.all([sb.from('deliveries').select('*,carriers(name),orders(address)').order('ship_date'),sb.from('carriers').select('*').order('rate_per_km'),sb.from('orders').select('id,customer_name,status').neq('status','cancelled')]);
  if(d.error)throw d.error;const done=new Set(d.data.map(x=>x.order_id));CR=c.data||[];OR=(o.data||[]).filter(x=>!done.has(x.id));
  shell('deliveries',H('Delivery schedule',B('Schedule delivery','newDel()',''))+T(['Order','Deliver to','Carrier','Route','Distance','Ship date','Transit','Cost','Status'],d.data.map(x=>[x.order_id,esc(x.orders?.address),esc(x.carriers?.name),esc(x.route),x.distance_km+' km',x.ship_date,x.transit_days+' d',money(x.cost),`<select onchange="setDel(${x.id},this.value)">${['scheduled','in_transit','delivered','delayed'].map(s=>`<option ${s==x.status?'selected':''}>${s}</option>`).join('')}</select>`]))
  +H('Carriers (cheapest first)',B('New carrier','newCar()',''))+T(['Carrier','Rate per km'],CR.map(x=>[esc(x.name),money(x.rate_per_km)])))}
window.newDel=()=>modal('Schedule delivery',[['order_id','Order','select',opt(OR,x=>'#'+x.id+' '+x.customer_name)],['carrier_id','Carrier (cheapest first)','select',opt(CR,x=>x.name+' ₱'+x.rate_per_km+'/km')],['route','Route / stops'],['distance_km','Distance (km)','number'],['ship_date','Ship date','date'],['transit_days','Transit days','number']],v=>sb.from('deliveries').insert({...v,cost:v.distance_km*CR.find(c=>c.id==v.carrier_id).rate_per_km}));
window.newCar=()=>modal('New carrier',[['name','Name'],['rate_per_km','Rate per km (₱)','number']],v=>sb.from('carriers').insert(v));
window.setDel=async(id,s)=>{const r=await sb.from('deliveries').update({status:s,delivered_on:s=='delivered'?new Date().toISOString().slice(0,10):null}).eq('id',id).select('order_id').single();
  const m={in_transit:'shipped',delivered:'delivered'}[s];if(m&&r.data)await sb.from('orders').update({status:m}).eq('id',r.data.order_id);toast('Status updated');deliveries()};

async function users(){
  const{data,error}=await sb.from('profiles').select('*').order('created_at');if(error)throw error;
  shell('users',H('Users and roles')+T(['Name','Email','Role'],data.map(x=>[esc(x.full_name),esc(x.email),`<select onchange="ok(sb.from('profiles').update({role:this.value}).eq('id','${x.id}'),'Role updated')">${['customer',...Object.keys(ACC)].map(r=>`<option ${r==x.role?'selected':''}>${r}</option>`).join('')}</select>`])))}

/* ---------- ordering options ---------- */
const STORE={gcashName:'Toolbench Supply',gcashNumber:'0917 000 0000'},   // put your real GCash details here (and a QR image named gcash-qr.png)
BR=['Bacolod Main Branch','Talisay Branch','Silay Branch'],SL=['Morning (8am-12pm)','Afternoon (1pm-5pm)','Evening (5pm-8pm)'],
dopts=a=>a.map(x=>`<option>${esc(x)}</option>`).join('');
const PS='https://psgc.gitlab.io/api',jget=async u=>{const r=await fetch(PS+u);if(!r.ok)throw new Error('psgc');return r.json()},
fill=(id,a,ph)=>{$('#'+id).innerHTML=`<option value="">${ph}</option>`+[...a].sort((x,y)=>x.name.localeCompare(y.name)).map(x=>`<option value="${esc(x.name)}" data-c="${x.code}">${esc(x.name)}</option>`).join('')},
code=id=>$('#'+id).selectedOptions[0]?.dataset.c;
let PSP,PEND;
const addrFallback=()=>['pv','ct','bg'].forEach(id=>{const s=$('#'+id);if(!s||s.tagName!='SELECT')return;const i=document.createElement('input');i.id=id;i.required=!$('#dv').hidden;i.placeholder={pv:'Province',ct:'City / municipality',bg:'Barangay'}[id];s.replaceWith(i)});
window.addrInit=async()=>{try{PSP=PSP||await jget('/provinces/');fill('pv',PSP,'Select province');$('#pv').value='Negros Occidental';if($('#pv').value)await provChange()}catch(e){addrFallback()}};
window.provChange=async()=>{$('#ct').innerHTML='<option value="">Loading…</option>';$('#bg').innerHTML='<option value="">Select city first</option>';
  const c=code('pv');if(!c)return fill('ct',[],'Select province first');
  try{fill('ct',await jget(`/provinces/${c}/cities-municipalities/`),'Select city / municipality')}catch(e){addrFallback()}};
window.cityChange=async()=>{$('#bg').innerHTML='<option value="">Loading…</option>';const c=code('ct');if(!c)return fill('bg',[],'Select city first');
  try{fill('bg',await jget(`/cities-municipalities/${c}/barangays/`),'Select barangay')}catch(e){addrFallback()}};
const checkoutForm=()=>{const ds=Array.from({length:7},(_,i)=>new Date(Date.now()+(i+1)*864e5));
  return `<form class="form" onsubmit="return checkout(event)"><h3>Checkout</h3><div class="fgrid">
<label>Full name<input id="cn" required></label><label>Phone number<input id="cp" required></label>
<label>Fulfilment<select id="dm" onchange="dmChange()"><option value="delivery">Home delivery</option><option value="pickup">Store pickup</option></select></label>
<label>Preferred date<select id="dd">${ds.map(d=>`<option value="${d.toISOString().slice(0,10)}">${d.toLocaleDateString('en-PH',{weekday:'short',month:'short',day:'numeric'})}</option>`).join('')}</select></label>
<label>Time slot<select id="sl">${dopts(SL)}</select></label><label>Payment method<select id="pm"></select></label></div>
<div id="dv" class="fgrid"><label>Province<select id="pv" onchange="provChange()" required><option value="">Loading…</option></select></label><label>City / municipality<select id="ct" onchange="cityChange()" required></select></label><label>Barangay<select id="bg" required></select></label><label>House no., street, subdivision<input id="ca" placeholder="e.g. 12 Lacson St., Villa Angela" required></label></div>
<div id="pk" class="fgrid" hidden><label>Pickup branch<select id="br">${dopts(BR)}</select></label></div>
<label>Order notes (optional)<textarea id="nt" placeholder="Landmarks, gate code, special requests"></textarea></label><button>Review order and pay</button></form>`};
window.dmChange=()=>{const p=$('#dm').value=='pickup';$('#dv').hidden=p;$('#pk').hidden=!p;['pv','ct','bg','ca'].forEach(id=>{const e=$('#'+id);if(e)e.required=!p});
  $('#pm').innerHTML=dopts(p?['Cash at store','GCash (pay now)','Card at store']:['Cash on delivery','GCash (pay now)','Card on delivery']);
  const sub=+$('#tot').dataset.sub,fee=p||sub>=5000?0:150;$('#tot').innerHTML=`Subtotal ${money(sub)} · Delivery ${fee?money(fee):'Free'} · <b>Total ${money(sub+fee)}</b>`};

/* order slip and payment windows */
const slip=h=>{let d=$('#slipd');if(!d){d=document.createElement('dialog');d.id='slipd';document.body.append(d)}d.onclose=()=>{if(location.hash=='#cart'&&!cart.length)route()};d.innerHTML=h;if(!d.open)d.showModal()};
const addrText=o=>o.pk?o.address+' (store pickup)':[o.address,o.barangay,o.city,o.province].filter(Boolean).join(', ');
const slipBody=(o,oid)=>`<div class="slip"><div class="row"><b>Toolbench Supply</b><span>${oid?'Order #'+oid:'Order review'}</span></div>${T(['Item','Qty','Amount'],o.rows.map(r=>[esc(r.p.name),r.q,money(r.q*r.p.price)]))}
<div class="row"><span>Subtotal</span><span>${money(o.sub)}</span></div><div class="row"><span>Delivery fee</span><span>${o.fee?money(o.fee):'Free'}</span></div><div class="row"><b>Total</b><b>${money(o.sub+o.fee)}</b></div>
<p><b>${o.pk?'Pickup at':'Deliver to'}:</b> ${esc(addrText(o))}<br><b>When:</b> ${esc(o.date)} · ${esc(o.slot)}<br><b>Contact:</b> ${esc(o.name)} · ${esc(o.phone)}<br><b>Payment:</b> ${esc(o.pay)}${o.notes?'<br><b>Notes:</b> '+esc(o.notes):''}</p></div>`;
const payBlock=(o,done)=>{const t=money(o.sub+o.fee);
  if(o.pay.startsWith('GCash'))return `<div class="notice"><b>Pay with GCash</b><br>Send <b>${t}</b> to <b>${esc(STORE.gcashName)}</b> · <b>${esc(STORE.gcashNumber)}</b><img src="gcash-qr.png" alt="" class="qr" onerror="this.remove()">${done?'':'<label>GCash reference number<input id="pr" placeholder="Reference no. from your GCash receipt" required></label>'}<small>Staff will verify your payment before processing your order.</small></div>`;
  return `<div class="notice">${o.pay.startsWith('Card')?'Please have your card ready. A card terminal will be available at handover.':'Please prepare <b>'+t+'</b> in cash. Exact change is appreciated.'}</div>`};
window.checkout=async e=>{e.preventDefault();if(!user){location.hash='login';return false}
  const pk=$('#dm').value=='pickup',rows=cartRows().filter(r=>r.s!==false),sub=rows.reduce((a,r)=>a+r.q*r.p.price,0);
  if(!rows.length){toast('Tick at least one item to check out');return false}PEND={pk,rows,sub,fee:pk||sub>=5000?0:150,name:$('#cn').value.trim(),phone:$('#cp').value.trim(),address:pk?$('#br').value:$('#ca').value.trim(),barangay:pk?null:$('#bg').value,city:pk?null:$('#ct').value,province:pk?null:$('#pv').value,date:$('#dd').value,slot:$('#sl').value,pay:$('#pm').value,notes:$('#nt').value.trim()};
  slip(`<form onsubmit="return confirmOrder(event)"><h3>Review and confirm</h3>${slipBody(PEND)}${payBlock(PEND)}<div class="row noprint"><button class="alt" type="button" onclick="$('#slipd').close()">Back</button><button>Confirm order</button></div></form>`);return false};
window.confirmOrder=async e=>{e.preventDefault();const o=PEND,b=e.submitter;o.ref=($('#pr')?.value||'').trim();if(b)b.disabled=true;
  const{data,error}=await sb.rpc('place_order',{p_name:o.name,p_phone:o.phone,p_address:o.address,p_items:o.rows.map(r=>({product_id:r.id,variant_id:r.v||null,qty:r.q})),p_method:o.pk?'pickup':'delivery',p_province:o.province,p_city:o.city,p_barangay:o.barangay,p_date:o.date,p_slot:o.slot,p_payment:o.pay,p_notes:o.notes||null,p_pay_ref:o.ref||null});
  if(error){if(b)b.disabled=false;toast(error.message);return false}
  const done=new Set(o.rows.map(r=>r.k));cart=cart.filter(i=>!done.has(i.id+'_'+(i.v||0)));saveCart();
  slip(`<h3>✅ Order placed</h3>${slipBody(o,data)}${payBlock(o,true)}${o.ref?`<p>GCash reference: <b>${esc(o.ref)}</b> (awaiting verification)</p>`:''}<div class="row noprint"><button class="alt" type="button" onclick="window.print()">Print slip</button><button type="button" onclick="$('#slipd').close();location.hash='orders'">View my orders</button></div>`);return false};
window.setPay=(id,v)=>ok(sb.from('orders').update({payment_status:v}).eq('id',id),'Payment updated');

/* ---------- AI chatbot and insights (needs the "ai" Edge Function) ---------- */
const chatH=[];
function chatInit(){const d=document.createElement('div');
  d.innerHTML=`<button id="chatbtn" onclick="chatToggle()">💬 Ask us</button><div id="chat" hidden><div class="chead"><b>Toolbench Assistant</b><button class="alt" onclick="chatToggle()" aria-label="Close">✕</button></div><div id="cmsg"></div><form onsubmit="return chatSend(event)"><input id="cin" placeholder="Ask about products or your order" autocomplete="off" required><button>Send</button></form></div>`;
  document.body.append(d);chatAdd('bot','Hi! I can help you find tools, compare products and explain how ordering works. What are you working on?')}
const chatAdd=(w,t)=>{const m=$('#cmsg'),e=document.createElement('div');e.className='cm '+w;e.textContent=t;m.append(e);m.scrollTop=m.scrollHeight;return e};
window.chatToggle=()=>{const c=$('#chat');c.hidden=!c.hidden;if(!c.hidden)$('#cin').focus()};
window.chatSend=async e=>{e.preventDefault();const i=$('#cin'),t=i.value.trim();if(!t)return false;i.value='';
  chatAdd('me',t);chatH.push({role:'user',content:t});const w=chatAdd('bot','…');
  const{data,error}=await sb.functions.invoke('ai',{body:{mode:'chat',messages:chatH}});
  if(error||data?.error){chatH.pop();w.textContent='Sorry, the assistant is unavailable right now. Please try again later.'}
  else{w.textContent=data.reply;chatH.push({role:'assistant',content:data.reply})}return false};
window.insights=async()=>{const b=$('#aibox');b.textContent='Analyzing your data…';
  const{data,error}=await sb.functions.invoke('ai',{body:{mode:'insights'}});
  b.textContent=error||data?.error?'Could not generate insights. Check that the ai function is deployed and its API key is set.':data.reply};

/* ---------- photos, quick edit, search ---------- */
const canEdit=()=>!!ACC[role]?.includes('products');
window.zoom=id=>{const p=prods.find(x=>x.id==id);if(!p)return;let d=$('#zoomd');
  if(!d){d=document.createElement('dialog');d.id='zoomd';d.onclick=e=>{if(e.target===d)d.close()};document.body.append(d)}
  d.innerHTML=`<button class="alt zx" onclick="$('#zoomd').close()" aria-label="Close">✕</button><div class="zimg">${p.image_url?`<img src="${esc(p.image_url)}" alt="${esc(p.name)}">`:'🔧'}</div><div class="zinfo"><span class="cat">${esc(cats.find(c=>c.id==p.category_id)?.name)}</span><h3>${esc(p.name)}</h3>${p.brand?`<span class="brand">by ${esc(p.brand)}</span>`:''}${vsel(p,'zv')}<p>${esc(p.description)}</p><span class="tag ${p.stock<=0?'bad':p.stock<=p.reorder_level?'warn':'ok'}">${p.stock<=0?'Out of stock':p.stock+' in stock'}</span><button ${p.stock<=0?'disabled':''} onclick="addSel(${p.id},'zv');$('#zoomd').close()">Add to cart</button><button class="buy" ${p.stock<=0?'disabled':''} onclick="buyNow(${p.id},'zv')">Buy now</button>${famOf(p).length>1?`<button class="alt" onclick="$('#zoomd').close();compare(${p.id})">⚖️ Compare brands (${famOf(p).length})</button>`:''}${canEdit()?`<button class="alt" onclick="$('#zoomd').close();editProd(${p.id})">✏️ Edit this product</button>`:''}</div>`;d.showModal()};
window.editProd=async id=>{let x={name:'',description:'',price:0,stock:0,reorder_level:10,image_url:'',active:true,category_id:cats[0]?.id};
  if(id){const r=await sb.from('products').select('*').eq('id',id).single();if(r.error)return toast(r.error.message);x=r.data;window.VOLD=(await sb.from('product_variants').select('*').eq('product_id',id).order('id')).data||[]}else window.VOLD=[]
  let d=$('#ped');if(!d){d=document.createElement('dialog');d.id='ped';document.body.append(d)}
  d.innerHTML=`<form class="form" onsubmit="return saveProd(event,${id||0})"><h3>${id?'Edit product':'New product'}</h3><img id="pimg" class="pprev" src="${esc(x.image_url||'')}" alt="" ${x.image_url?'':'hidden'}>
<label>Name<input name="name" value="${esc(x.name)}" required></label><label>Description<textarea name="description">${esc(x.description)}</textarea></label>
<label>Category<select name="category_id">${cats.map(c=>`<option value="${c.id}" ${c.id==x.category_id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
<div class="fgrid"><label>Brand<input name="brand" value="${esc(x.brand||'')}" placeholder="e.g. Makita"></label><label>Compare group (same item, other brands)<input name="family" value="${esc(x.family||'')}" placeholder="e.g. Cordless Drill 12V"></label><label>Option type<select name="option_label">${['Size / option','Size','Color','Length','Gauge','Capacity','Type'].map(o=>`<option ${o==(x.option_label||'Size / option')?'selected':''}>${o}</option>`).join('')}</select></label></div>
<div class="fgrid"><label>Price (₱)<input name="price" type="number" step="0.01" min="0" value="${x.price}" required></label><label>Stock<input name="stock" type="number" min="0" value="${x.stock}" required></label><label>Reorder level<input name="reorder_level" type="number" min="0" value="${x.reorder_level}" required></label></div>
<label>Upload a photo<input type="file" accept="image/*" onchange="upImg(this)"></label>
<label>or paste an image link<input name="image_url" id="piu" value="${esc(x.image_url||'')}" oninput="$('#pimg').src=this.value;$('#pimg').hidden=!this.value"></label>
<div class="vbox"><b>Sizes / options</b><small class="mut">Leave empty if the product has one size. When sizes exist, price and stock come from them.</small><div id="vr">${VOLD.map(vrow).join('')}</div><button type="button" class="alt" onclick="$('#vr').insertAdjacentHTML('beforeend',vrow({}))">+ Add size</button></div>
<label class="chk"><input type="checkbox" name="active" ${x.active?'checked':''}> Show in store</label>
<div class="row"><button>Save</button>${id?`<button type="button" class="alt dng" onclick="delProd(${id})">🗑 Delete</button>`:''}<button type="button" class="alt" onclick="$('#ped').close()">Cancel</button></div></form>`;d.showModal()};
window.editP=id=>editProd(id);
window.upImg=async inp=>{const f=inp.files[0];if(!f)return;if(f.size>5e6)return toast('Photo must be under 5 MB');
  const path=Date.now()+'-'+f.name.replace(/[^\w.-]/g,'_'),{error}=await sb.storage.from('product-images').upload(path,f,{contentType:f.type});
  if(error)return toast(error.message);const u=sb.storage.from('product-images').getPublicUrl(path).data.publicUrl;
  $('#piu').value=u;$('#pimg').src=u;$('#pimg').hidden=false;toast('Photo uploaded. Press Save.')};
window.saveProd=async(e,id)=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target)),
  o={name:v.name,description:v.description,category_id:+v.category_id,price:+v.price,stock:+v.stock,reorder_level:+v.reorder_level,image_url:(v.image_url||'').trim()||null,active:!!v.active,brand:(v.brand||'').trim()||null,family:(v.family||'').trim()||null,option_label:v.option_label||'Size / option'};
  let pid=id,error;if(id)({error}=await sb.from('products').update(o).eq('id',id));else{const r=await sb.from('products').insert(o).select('id').single();error=r.error;pid=r.data?.id}
  if(error)return toast(error.message),false;
  const rows=[...document.querySelectorAll('#vr .vrow')].map(r=>({id:r.dataset.id?+r.dataset.id:null,label:r.querySelector('.vl').value.trim(),price:+r.querySelector('.vp').value,stock:+r.querySelector('.vs').value||0})).filter(r=>r.label);
  const keep=new Set(rows.filter(r=>r.id).map(r=>r.id)),gone=(window.VOLD||[]).filter(v=>!keep.has(v.id)).map(v=>v.id);
  if(gone.length){const d=await sb.from('product_variants').delete().in('id',gone);if(d.error)return toast(d.error.message),false}
  for(const r of rows){const q=r.id?await sb.from('product_variants').update({label:r.label,price:r.price,stock:r.stock}).eq('id',r.id):await sb.from('product_variants').insert({product_id:pid,label:r.label,price:r.price,stock:r.stock});if(q.error)return toast(q.error.message),false}
  $('#ped').close();toast('Product saved');route();return false};
window.aFilter=()=>{const q=($('#aq').value||'').toLowerCase();document.querySelectorAll('#app table tr').forEach(r=>{if(r.querySelector('th'))return;
  const c=r.cloneNode(true);c.querySelectorAll('select,button').forEach(e=>e.remove());
  r.hidden=!!q&&!(c.textContent+' '+[...r.querySelectorAll('select')].map(s=>s.value).join(' ')).toLowerCase().includes(q)})};

/* ---------- sizes / options ---------- */
let VARS={};
const loadVars=async()=>{const r=await sb.from('product_variants').select('*').order('price');VARS={};(r.data||[]).forEach(v=>(VARS[v.product_id]=VARS[v.product_id]||[]).push(v))};
const vsel=(p,pre)=>{const vs=VARS[p.id];if(!vs?.length)return `<div class="price">${money(p.price)}</div>`;const f=vs.find(v=>v.stock>0)||vs[0];
  return `<label class="vsel">${esc(p.option_label||'Size / option')}<select id="${pre}${p.id}" onchange="vpick(${p.id},'${pre}')">${vs.map(v=>`<option value="${v.id}" ${v.stock<=0?'disabled':''}>${esc(v.label)}${v.stock<=0?' (out of stock)':''}</option>`).join('')}</select></label><div class="price" id="${pre}p${p.id}">${money(f.price)}</div>`};
window.vpick=(id,pre)=>{const v=(VARS[id]||[]).find(x=>x.id==$('#'+pre+id).value);if(v)$('#'+pre+'p'+id).textContent=money(v.price)};
window.add=(id,vid)=>{let i=cart.find(x=>x.id==id&&(x.v||null)==(vid||null));if(i)i.q++;else cart.push(i={id,v:vid||null,q:1});i.s=true;saveCart();toast('Added to cart')};
window.addSel=(id,pre)=>{const s=$('#'+pre+id);add(id,s?+s.value:null)};
const cartRows=()=>cart.map(i=>{const p=prods.find(p=>p.id==i.id),v=i.v?(VARS[i.id]||[]).find(x=>x.id==i.v):null;
  if(!p||(i.v&&!v)||(!i.v&&VARS[i.id]?.length))return null;
  return{...i,p:v?{...p,name:p.name+' ('+v.label+')',price:v.price,stock:v.stock}:p,k:i.id+'_'+(i.v||0)}}).filter(Boolean);
const cartItem=r=>cart.find(x=>x.id==r.id&&(x.v||null)==(r.v||null));
window.qty2=(k,v)=>{const r=cartRows().find(x=>x.k==k);if(!r)return;cartItem(r).q=Math.min(Math.max(1,parseInt(v)||1),r.p.stock||999);saveCart();cartView()};
window.rm2=k=>{const r=cartRows().find(x=>x.k==k);if(!r)return;cart=cart.filter(x=>x!==cartItem(r));saveCart();cartView()};
const vrow=v=>`<div class="vrow" data-id="${v.id||''}"><input class="vl" placeholder="Size (e.g. 1/2 in)" value="${esc(v.label||'')}"><input class="vp" type="number" step="0.01" min="0" placeholder="₱ price" value="${v.price??''}"><input class="vs" type="number" min="0" placeholder="Stock" value="${v.stock??''}"><button type="button" class="alt" onclick="this.parentNode.remove()" aria-label="Remove size">✕</button></div>`;

/* ---------- buy now, cart selection, brand compare, delete, admin AI chat ---------- */
const famOf=p=>p.family?prods.filter(x=>x.family==p.family):[];
window.cardClick=(e,id)=>{if(e.target.closest('button,select,option,label,a,input'))return;zoom(id)};
window.buyNow=(id,pre)=>{const s=$('#'+pre+id),vid=s?+s.value:null;let i=cart.find(x=>x.id==id&&(x.v||null)==(vid||null));if(!i)cart.push(i={id,v:vid,q:1});
  cart.forEach(x=>x.s=false);i.s=true;saveCart();const z=$('#zoomd');if(z?.open)z.close();location.hash=='#cart'?route():location.hash='cart'};
const selUpdate=()=>{const sub=cartRows().filter(r=>r.s!==false).reduce((a,r)=>a+r.q*r.p.price,0);if(!$('#tot'))return;$('#tot').dataset.sub=sub;if($('#dm'))dmChange();else $('#tot').textContent='Total: '+money(sub)};
window.togSel=(k,on)=>{const r=cartRows().find(x=>x.k==k);if(!r)return;cartItem(r).s=on;saveCart();selUpdate()};
window.selAll=on=>{cartRows().forEach(r=>cartItem(r).s=on);saveCart();cartView()};
window.compare=id=>{const p=prods.find(x=>x.id==id),fam=famOf(p);if(fam.length<2)return;let d=$('#cmpd');
  if(!d){d=document.createElement('dialog');d.id='cmpd';d.onclick=e=>{if(e.target===d)d.close()};document.body.append(d)}
  const low=Math.min(...fam.map(x=>+x.price));
  d.innerHTML=`<div class="row"><h3>Compare brands: ${esc(p.family)}</h3><button class="alt" onclick="$('#cmpd').close()" aria-label="Close">✕</button></div>${T(['Brand','Price','Stock','Options','Details',''],[...fam].sort((a,b)=>a.price-b.price).map(x=>[`<b>${esc(x.brand||'Generic')}</b>${+x.price==low?' <span class="tag ok">Lowest price</span>':''}`,(VARS[x.id]?.length?'from ':'')+money(x.price),x.stock>0?x.stock+' in stock':'<span class="err">Out of stock</span>',VARS[x.id]?.length?esc(x.option_label||'Options')+': '+VARS[x.id].map(v=>esc(v.label)).join(', '):'—',esc(x.description),`<button onclick="$('#cmpd').close();zoom(${x.id})">View and choose</button>`]))}`;d.showModal()};
window.delProd=async id=>{if(!confirm('Delete this product permanently? This cannot be undone.'))return;
  const{error}=await sb.from('products').delete().eq('id',id);
  if(error)return toast(error.code=='23503'?'This product has orders or plans, so it cannot be deleted. Untick "Show in store" to hide it instead.':error.message);
  $('#ped').close();toast('Product deleted');route()};
const AIH=[];
window.aiAsk=async e=>{e.preventDefault();const i=$('#aiq'),t=i.value.trim();if(!t)return false;i.value='';const box=$('#aichat');
  const add=(c,x)=>{const d=document.createElement('div');d.className='cm '+c;d.textContent=x;box.append(d);box.scrollTop=box.scrollHeight;return d};
  add('me',t);AIH.push({role:'user',content:t});const w=add('bot','…');
  const{data,error}=await sb.functions.invoke('ai',{body:{mode:'ask',messages:AIH}});
  if(error||data?.error){AIH.pop();w.textContent='Sorry, the analyst is unavailable right now.'}else{w.textContent=data.reply;AIH.push({role:'assistant',content:data.reply})}return false};

init();