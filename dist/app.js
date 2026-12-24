import {STORAGE_KEY, sectionDefs, templates, fonts, colorPresets, personalFields, keys, getTemplate, createBlank, createDemo, normalize, chooseTemplate, initialEntry, hasEntry, hasContent, visibleSections, getEntryDetails, plainText, skillsList, safeURL, esc, lines, atsChecks} from "./core.mjs";

const $=id=>document.getElementById(id);
const editor=$("editor-body"),paper=$("paper"),wrap=$("paper-wrap"),previewScroll=$("preview-scroll");
let data;
let storageAvailable=true;
try{
  const stored=localStorage.getItem(STORAGE_KEY);
  data=stored?normalize(JSON.parse(stored)):createDemo();
}catch{data=createDemo();storageAvailable=false;}
let currentTab="content";
let expanded=new Set(["personal"]);
let toastTimer;
let dragKey=null;
let printing=false;

function showToast(message){
  const element=$("toast"); element.textContent=message; element.hidden=false;
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>element.hidden=true,3200);
}
function save(){
  try{
    localStorage.setItem(STORAGE_KEY,JSON.stringify(data)); storageAvailable=true;
    $("save-status").textContent="Saved on this device";
  }catch{
    storageAvailable=false;$("save-status").textContent="Not saved — export a backup";
  }
}
function setPath(path,value){
  const parts=path.split(".");
  let obj=data; for(let i=0;i<parts.length-1;i++)obj=obj[parts[i]];
  obj[parts.at(-1)]=value;
}
function field(name,label,type,placeholder,value,full=false){
  const id="field-"+name.replaceAll(".","-");
  return '<div class="field '+(full?"full":"")+'"><label for="'+id+'">'+esc(label)+'</label>'+
    (type==="textarea"?'<textarea id="'+id+'" data-field="'+esc(name)+'" rows="4" maxlength="16000" placeholder="'+esc(placeholder)+'">'+esc(value)+'</textarea>':
    '<input id="'+id+'" data-field="'+esc(name)+'" type="'+type+'" maxlength="1000" placeholder="'+esc(placeholder)+'" value="'+esc(value)+'" autocomplete="off">')+'</div>';
}
function countFor(key){
  if(key==="personal")return "";
  const def=sectionDefs[key]; if(def.type==="collection")return data[key].filter(hasEntry).length;
  return hasContent(data,key)?"Added":"";
}
function iconButton(action, content, title, attrs="",disabled=false,extra=""){
  return '<button class="icon-btn '+extra+'" type="button" title="'+esc(title)+'" aria-label="'+esc(title)+'" data-action="'+action+'" '+attrs+(disabled?" disabled":"")+'>'+content+'</button>';
}
function sectionCard(key, content){
  const personal=key==="personal", isOpen=expanded.has(key), hidden=data.hidden.includes(key), count=countFor(key);
  return '<section class="section-card '+(isOpen?"open ":"")+(hidden?"hidden-section":"")+'"><div class="section-heading"><button class="section-toggle" data-action="toggle" data-key="'+key+'" aria-controls="section-'+key+'" aria-expanded="'+isOpen+'"><span class="chevron" aria-hidden="true">›</span><span>'+esc(personal?"Personal details":sectionDefs[key].label)+'</span>'+(count!==""&&count!==0?'<span class="count" data-count="'+key+'">'+count+'</span>':'')+'</button>'+
  (!personal?'<div class="section-tools"><button type="button" class="icon-btn" data-action="visibility" data-key="'+key+'" title="'+(hidden?"Show this section":"Hide this section")+'" aria-label="'+(hidden?"Show ":"Hide ")+esc(sectionDefs[key].label)+'" aria-pressed="'+!hidden+'">'+(hidden?"○":"◉")+'</button></div>':'')+'</div>'+
  (isOpen?'<div id="section-'+key+'" class="section-panel">'+content+'</div>':'')+'</section>';
}
function renderEntry(key,entry,index){
  const title=getEntryDetails(key,entry).title || "New "+sectionDefs[key].itemName;
  const attrs='data-key="'+key+'" data-index="'+index+'"';
  const fs=sectionDefs[key].fields.map(([k,label,type,ph])=>field(key+"."+index+"."+k,label,type,ph,entry[k],["textarea","url"].includes(type)||["title","degree","description","institution","company"].includes(k))).join("");
  return '<div class="entry-card"><div class="entry-top"><span class="entry-title" data-entry-title="'+key+'.'+index+'">'+esc(title)+'</span><div class="entry-actions">'+iconButton("entry-up","↑","Move entry up",attrs,index===0)+iconButton("entry-down","↓","Move entry down",attrs,index===data[key].length-1)+iconButton("remove","×","Remove entry",attrs,false,"danger")+'</div></div><div class="fields">'+fs+'</div></div>';
}
function contentFor(key){
  if(key==="personal")return '<div class="fields">'+personalFields.map(([k,label,type,ph])=>field("personal."+k,label,type,ph,data.personal[k],["name","headline","website","linkedin","github"].includes(k))).join("")+'</div>';
  const def=sectionDefs[key];
  if(def.type==="text"){
    return '<p class="helper">'+esc(def.hint)+'</p>'+field(key,def.label,"textarea",key==="skills"?"Python, Project Management, Excel…":"Write 2–4 sentences about your background.",data[key],true);
  }
  return (!data[key].length?'<p class="empty-section">Add '+(key==="education"?"your education":key==="experience"?"your work history":key==="languages"?"languages you speak":"relevant "+def.heading.toLowerCase())+' when ready.</p>':'')+data[key].map((e,i)=>renderEntry(key,e,i)).join("")+'<button class="add-entry" data-action="add" data-key="'+key+'">+ Add '+esc(def.itemName)+'</button>';
}
function renderContent(){
  const example=data.example?'<div class="example-banner"><span>Viewing a fictional example. Replace it with your details.</span><button data-action="blank">Start blank</button></div>':'';
  const order='<div class="reorder-card"><h3>Section order</h3><p>Drag sections or use the arrows to reorder your resume.</p><div class="reorder-list">'+data.order.map((k,i)=>'<div class="reorder-item" draggable="true" data-drag-key="'+k+'"><span class="drag-handle" aria-hidden="true">⋮⋮</span><span>'+esc(sectionDefs[k].label)+(data.hidden.includes(k)?' <small>(hidden)</small>':'')+'</span>'+iconButton("section-up","↑","Move "+sectionDefs[k].label+" up",'data-key="'+k+'"',i===0)+iconButton("section-down","↓","Move "+sectionDefs[k].label+" down",'data-key="'+k+'"',i===data.order.length-1)+'</div>').join("")+'</div></div>';
  return example+'<div class="section-list">'+sectionCard("personal",contentFor("personal"))+data.order.map(k=>sectionCard(k,contentFor(k))).join("")+'</div>'+order;
}
function miniPaper(t){
  return '<div aria-hidden="true" class="mini-paper '+t.id+'" style="--mini-accent:'+t.accent+'"><div class="mini-name"></div><div class="mini-contact"></div>'+[0,1,2,3].map(()=>'<div class="mini-heading"></div><div class="mini-line"></div><div class="mini-line"></div><div class="mini-line short"></div>').join("")+'</div>';
}
function renderTemplates(){
  return '<h2 class="panel-title">Choose your template</h2><p class="panel-description">Six original, single-column designs. Switch freely without losing your content.</p><div class="template-grid">'+templates.map(t=>'<button class="template-card '+(data.settings.template===t.id?"active":"")+'" data-action="template" data-key="'+t.id+'" aria-pressed="'+(data.settings.template===t.id)+'">'+miniPaper(t)+(data.settings.template===t.id?'<span class="selected-mark">✓</span>':'')+'<span class="template-name">'+esc(t.name)+'</span><span class="template-desc">'+esc(t.description)+'</span></button>').join("")+'</div><p class="notice">All templates are text-first. Switching templates also applies its default style settings; your content and paper size are retained.</p>';
}
function rangeField(key,label,min,max,step,suffix){
  const s=data.settings,id="style-"+key;
  return '<div class="range-field"><div class="range-label"><label for="'+id+'">'+label+'</label><output id="value-'+key+'">'+s[key]+suffix+'</output></div><input id="'+id+'" data-setting="'+key+'" data-suffix="'+suffix+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+s[key]+'"></div>';
}
function renderStyle(){
  const s=data.settings;
  return '<h2 class="panel-title">Make it your own</h2><p class="panel-description">Adjust the appearance without changing your content.</p><section class="settings-group"><h3>Typography</h3><div class="field"><label for="font-select">Font family</label><select id="font-select" data-setting="font">'+fonts.map(f=>'<option '+(f===s.font?"selected":"")+'>'+esc(f)+'</option>').join("")+'</select></div>'+rangeField("fontSize","Body text size",9,13,.5," pt")+rangeField("lineHeight","Line spacing",1.15,1.65,.05,"×")+'</section><section class="settings-group"><h3>Accent color</h3><div class="swatches">'+colorPresets.map(c=>'<button class="swatch '+(c===s.accent?"active":"")+'" data-action="color" data-key="'+c+'" style="background:'+c+'" title="'+c+'" aria-label="Use accent '+c+'" aria-pressed="'+(c===s.accent)+'"></button>').join("")+'<label class="sr-only" for="custom-color">Custom accent color</label><input id="custom-color" class="color-input" type="color" data-setting="accent" value="'+s.accent+'"></div><p class="helper">Dark colors work best for readability.</p></section><section class="settings-group"><h3>Page layout</h3><div class="field"><label for="page-size">Paper size</label><select id="page-size" data-setting="pageSize"><option '+(s.pageSize==="A4"?"selected":"")+'>A4</option><option '+(s.pageSize==="Letter"?"selected":"")+'>Letter</option></select></div>'+rangeField("margin","Page margins",10,25,1," mm")+rangeField("gap","Section spacing",6,22,1," px")+'</section><button class="btn secondary" data-action="reset-style">Reset template defaults</button>';
}
function renderATS(){
  const list=atsChecks(data),pass=list.filter(c=>c.pass).length;
  return '<h2 class="panel-title">ATS formatting check</h2><p class="panel-description">Check common readability and content issues before you export.</p><div class="ats-summary"><div class="ats-summary-top"><div class="label">Checks passed</div><strong>'+pass+' / '+list.length+'</strong></div><div class="progress-track" role="progressbar" aria-label="Checks passed" aria-valuenow="'+pass+'" aria-valuemin="0" aria-valuemax="'+list.length+'"><div class="progress-fill" style="width:'+(pass/list.length*100)+'%"></div></div><p>These local rules are not a score from an employer’s ATS and cannot guarantee successful parsing or selection.</p></div><div class="checklist">'+list.map(c=>'<div class="check '+(c.pass?"":"warn")+'"><span class="check-icon" aria-hidden="true">'+(c.pass?"✓":"!")+'</span><div><h3>'+esc(c.title)+'</h3><p>'+esc(c.detail)+'</p>'+(!c.pass&&c.target?'<button class="text-btn" data-action="fix-check" data-key="'+c.target+'">Review issue</button>':'')+'</div></div>').join("")+'</div><div class="text-preview"><h3>Plain-text preview</h3><p class="helper">Generated from your resume data in reading order; not extracted from the final PDF.</p><pre>'+esc(plainText(data)||"Your resume is empty.")+'</pre><button class="btn secondary small" data-action="copy-text">Copy text</button></div>';
}
function renderEditor(preserve=true){
  const y=preserve?editor.scrollTop:0;
  editor.innerHTML=({content:renderContent,templates:renderTemplates,style:renderStyle,ats:renderATS}[currentTab])();
  document.querySelectorAll(".tab").forEach(t=>{const active=t.dataset.tab===currentTab;t.classList.toggle("active",active);t.setAttribute("aria-selected",String(active));});
  editor.scrollTop=y;
}
function linkHtml(url,label=url){
  const target=safeURL(url);
  return target?'<a href="'+esc(target)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>':esc(label);
}
function renderEntryCV(key,e){
  const item=getEntryDetails(key,e),bullets=lines(item.description);
  return '<div class="cv-entry">'+(item.title?'<h3 class="cv-entry-title">'+esc(item.title)+'</h3>':'')+(item.meta?'<p class="cv-meta">'+esc(item.meta)+'</p>':'')+(item.date?'<p class="cv-date">'+esc(item.date)+'</p>':'')+(item.link?'<p class="cv-link">'+linkHtml(item.link)+'</p>':'')+(bullets.length?'<ul class="cv-bullets">'+bullets.map(b=>'<li>'+esc(b)+'</li>').join("")+'</ul>':'')+'</div>';
}
function renderPreview(){
  const p=data.personal,s=data.settings,t=getTemplate(s.template);
  paper.className="paper "+t.id;
  let vars={"--cv-accent":s.accent,"--cv-font":s.font,"--cv-size":s.fontSize+"pt","--cv-margin":s.margin+"mm","--cv-gap":s.gap+"px","--cv-leading":s.lineHeight,"--cv-width":s.pageSize==="Letter"?"8.5in":"210mm","--cv-height":s.pageSize==="Letter"?"11in":"297mm"};
  for(const [key,value] of Object.entries(vars))paper.style.setProperty(key,value);
  let contact=[["email",p.email],["phone",p.phone],["location",p.location],["website",p.website],["linkedin",p.linkedin],["github",p.github]].filter(([,v])=>v.trim());
  const header='<header class="cv-header">'+(p.name.trim()?'<h1 class="cv-name">'+esc(p.name.trim())+'</h1>':'')+(p.headline.trim()?'<p class="cv-headline">'+esc(p.headline.trim())+'</p>':'')+(contact.length?'<div class="cv-contact">'+contact.map(([key,v])=>'<span>'+(['website','linkedin','github'].includes(key)?linkHtml(v):esc(v.trim()))+'</span>').join("")+'</div>':'')+'</header>';
  const sections=visibleSections(data).map(k=>'<section class="cv-section"><h2 class="cv-section-title">'+esc(sectionDefs[k].heading)+'</h2>'+(k==="summary"?'<p class="cv-summary">'+esc(data[k].trim())+'</p>':k==="skills"?'<p class="cv-skills">'+esc(skillsList(data[k]).join(", "))+'</p>':data[k].filter(hasEntry).map(e=>renderEntryCV(k,e)).join(""))+'</section>').join("");
  paper.innerHTML=contact.length||p.name.trim()||p.headline.trim()||sections?header+sections:'<p class="cv-placeholder">Your resume preview will appear as you add content.</p>';
  $("preview-type").textContent=t.name+" · "+s.pageSize;
  $("page-rule").textContent="@page { size: "+s.pageSize+"; margin: "+s.margin+"mm; }";
  fitPreview();
}
function fitPreview(){
  if(printing)return;
  const s=data.settings;
  const baseW=s.pageSize==="Letter"?816:210*96/25.4;
  const baseH=s.pageSize==="Letter"?1056:297*96/25.4;
  const available=previewScroll.clientWidth-(window.innerWidth<=730?20:52);
  const mode=$("zoom-select").value;
  const scale=mode==="fit"?Math.max(.25,Math.min(1,available/baseW)):Number(mode);
  paper.style.zoom=String(scale);
  wrap.style.width=(baseW*scale)+"px";
  $("preview-note").textContent=paper.offsetHeight>baseH+5?"Your resume is longer than one page. Review all pages in the PDF print dialog.":"Preview reflects your selected style and paper size. Final pagination may vary by browser.";
}
function refresh(){
  $("resume-name").value=data.documentName; renderEditor();renderPreview();save();
}
function changeTab(tab,focusKey){
  currentTab=tab;
  if(focusKey)expanded.add(focusKey);
  renderEditor(false);
  if(focusKey)requestAnimationFrame(()=>document.querySelector('[data-action="toggle"][data-key="'+focusKey+'"]')?.scrollIntoView({block:"start",behavior:"smooth"}));
}
function confirmChange(title,message){
  const dialog=$("confirm-dialog");$("confirm-title").textContent=title;$("confirm-message").textContent=message;
  dialog.returnValue="";dialog.showModal();
  return new Promise(resolve=>dialog.addEventListener("close",()=>resolve(dialog.returnValue==="confirm"),{once:true}));
}
function move(arr,index,delta){
  if(index<0||index+delta<0||index+delta>=arr.length)return;
  const [value]=arr.splice(index,1);arr.splice(index+delta,0,value);
}
function backup(){
  const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=(data.documentName||"resume").replace(/[^a-zA-Z0-9_-]+/g,"-").replace(/^-|-$/g,"")+".json";
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);showToast("Resume backup exported.");
}
async function copyText(){
  const text=plainText(data);
  try{await navigator.clipboard.writeText(text);}
  catch{
    const el=document.createElement("textarea");el.value=text;document.body.append(el);el.select();const ok=document.execCommand("copy");el.remove();if(!ok){showToast("Select the text in the preview to copy it.");return;}
  }showToast("Plain text copied.");
}
async function handleAction(button){
  const {action,key,index}=button.dataset;const i=Number(index);
  $("files-menu").hidden=true;$("files-btn").setAttribute("aria-expanded","false");
  switch(action){
    case "toggle":expanded.has(key)?expanded.delete(key):expanded.add(key);renderEditor();return;
    case "visibility":data.hidden=data.hidden.includes(key)?data.hidden.filter(k=>k!==key):[...data.hidden,key];break;
    case "add":data[key].push(initialEntry(key));data.hidden=data.hidden.filter(k=>k!==key);expanded.add(key);break;
    case "remove":data[key].splice(i,1);break;
    case "entry-up":move(data[key],i,-1);break;
    case "entry-down":move(data[key],i,1);break;
    case "section-up":move(data.order,data.order.indexOf(key),-1);break;
    case "section-down":move(data.order,data.order.indexOf(key),1);break;
    case "template":chooseTemplate(data,key);break;
    case "color":data.settings.accent=key;break;
    case "reset-style":chooseTemplate(data,data.settings.template);break;
    case "fix-check":changeTab(key==="style"?"style":"content",key==="style"?null:key);return;
    case "copy-text":await copyText();return;
    case "backup":backup();return;
    case "import":$("import-file").click();return;
    case "blank":
      if(!await confirmChange("Start a blank resume?","This replaces your current draft. Export a JSON backup first if you want to keep it."))return;
      data=createBlank();expanded=new Set(["personal"]);currentTab="content";break;
    case "sample":
      if(!await confirmChange("Load the example resume?","This replaces your current draft with fictional example content."))return;
      data=createDemo();expanded=new Set(["personal"]);currentTab="content";break;
    case "clear":
      if(!await confirmChange("Clear this resume?","All current resume information on this device will be removed and replaced with a blank draft."))return;
      try{localStorage.removeItem(STORAGE_KEY);}catch{}data=createBlank();expanded=new Set(["personal"]);currentTab="content";showToast("Resume cleared.");break;
    default:return;
  }
  refresh();
  if(action==="add")requestAnimationFrame(()=>{const el=document.querySelector('[data-field="'+key+'.'+(data[key].length-1)+'.'+sectionDefs[key].fields[0][0]+'"]');el?.focus({preventScroll:true});el?.scrollIntoView({block:"nearest"});});
}
document.addEventListener("click",e=>{
  const button=e.target.closest("[data-action]");if(button&&!button.disabled){handleAction(button);return;}
  const tab=e.target.closest("[data-tab]");if(tab){changeTab(tab.dataset.tab);return;}
  if(!$("files-menu").hidden&&!e.target.closest("#files-menu,#files-btn")){$("files-menu").hidden=true;$("files-btn").setAttribute("aria-expanded","false");}
});
editor.addEventListener("input",e=>{
  const el=e.target;
  if(el.dataset.field){
    const path=el.dataset.field;setPath(path,el.value);
    const components=path.split(".");
    if(components.length===3){
      const [k,i]=components,titleEl=editor.querySelector('[data-entry-title="'+k+'.'+i+'"]');
      if(titleEl)titleEl.textContent=getEntryDetails(k,data[k][Number(i)]).title||"New "+sectionDefs[k].itemName;
    }
    renderPreview();save();return;
  }
  if(el.dataset.setting){
    const key=el.dataset.setting;
    data.settings[key]=el.type==="range"?Number(el.value):el.value;
    const display=$("value-"+key);if(display)display.textContent=el.value+(el.dataset.suffix||"");
    if(key==="accent")editor.querySelectorAll(".swatch").forEach(b=>{const active=b.dataset.key===el.value;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));});
    renderPreview();save();
  }
});
editor.addEventListener("change",e=>{
  if(e.target.matches("select[data-setting]")){data.settings[e.target.dataset.setting]=e.target.value;renderPreview();save();}
});
editor.addEventListener("dragstart",e=>{
  const row=e.target.closest("[data-drag-key]");if(!row)return;
  dragKey=row.dataset.dragKey;e.dataTransfer.setData("text/plain",dragKey);e.dataTransfer.effectAllowed="move";
});
editor.addEventListener("dragover",e=>{
  const row=e.target.closest("[data-drag-key]");if(!dragKey||!row)return;e.preventDefault();
  editor.querySelectorAll(".drag-over").forEach(el=>el.classList.remove("drag-over"));row.classList.add("drag-over");
});
editor.addEventListener("dragleave",e=>{e.target.closest("[data-drag-key]")?.classList.remove("drag-over");});
editor.addEventListener("drop",e=>{
  const row=e.target.closest("[data-drag-key]");if(!dragKey||!row)return;e.preventDefault();
  const a=data.order.indexOf(dragKey),b=data.order.indexOf(row.dataset.dragKey);move(data.order,a,b-a);dragKey=null;refresh();
});
editor.addEventListener("dragend",()=>{dragKey=null;editor.querySelectorAll(".drag-over").forEach(el=>el.classList.remove("drag-over"));});
$("resume-name").addEventListener("input",e=>{data.documentName=e.target.value.slice(0,80);save();});
$("files-btn").addEventListener("click",()=>{const menu=$("files-menu");menu.hidden=!menu.hidden;$("files-btn").setAttribute("aria-expanded",String(!menu.hidden));});
$("import-file").addEventListener("change",async e=>{
  const file=e.target.files?.[0];e.target.value="";if(!file)return;
  if(file.size>2*1024*1024){showToast("The backup file is too large.");return;}
  try{
    const next=normalize(JSON.parse(await file.text()));
    if(!await confirmChange("Import this resume?","This replaces your current draft with the selected backup."))return;
    data=next;expanded=new Set(["personal"]);currentTab="content";refresh();showToast("Resume imported.");
  }catch(err){showToast(err.message||"Could not import this backup.");}
});
$("zoom-select").addEventListener("change",fitPreview);
window.addEventListener("resize",fitPreview);
if(window.ResizeObserver)new ResizeObserver(fitPreview).observe(previewScroll);
$("mobile-preview").addEventListener("click",()=>{document.body.classList.add("mobile-show-preview");requestAnimationFrame(fitPreview);});
$("mobile-edit").addEventListener("click",()=>document.body.classList.remove("mobile-show-preview"));
$("download-btn").addEventListener("click",()=>{
  if(!data.personal.name.trim()&&!data.personal.headline.trim()&&!visibleSections(data).length){showToast("Add resume content before exporting.");return;}
  const dialog=$("print-dialog");dialog.returnValue="";
  const notice=dialog.querySelector(".notice");notice.textContent=data.example?"This draft includes fictional example content. Make sure it has been replaced before you apply for a job.":"Your file is generated locally with selectable text. Always review all pages before saving.";
  dialog.showModal();
  dialog.addEventListener("close",()=>{if(dialog.returnValue==="confirm"){document.title=(data.personal.name.trim()||data.documentName||"Resume")+" - Resume";window.print();}},{once:true});
});
window.addEventListener("beforeprint",()=>{printing=true;});
window.addEventListener("afterprint",()=>{printing=false;document.title="ResumeKit — CV builder";fitPreview();});
refresh();
