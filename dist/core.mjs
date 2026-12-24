export const VERSION = 1;
export const STORAGE_KEY = "resumekit-draft-v1";
export const sectionDefs = {
  summary: {label: "Professional summary", heading: "Summary", type: "text", hint: "Briefly explain your background, strengths, and the value you bring."},
  experience: {label: "Work experience", heading: "Experience", type: "collection", itemName: "experience", fields: [
    ["title","Job title","text","e.g. Software Engineer"], ["company","Company","text","e.g. Acme Ltd."], ["location","Location","text","e.g. Kolkata, India"], ["start","Start date","text","e.g. Mar 2023"], ["end","End date","text","e.g. Present"], ["description","Achievements & responsibilities","textarea","One bullet per line. Use action verbs and measurable results."]]},
  education: {label: "Education", heading: "Education", type: "collection", itemName: "education", fields: [
    ["degree","Degree or qualification","text","e.g. B.Tech in Computer Science"], ["institution","Institution","text","e.g. University name"], ["location","Location","text","e.g. Kolkata"], ["start","Start date","text","e.g. 2020"], ["end","End date","text","e.g. 2024"], ["description","Details","textarea","Optional coursework, awards, or achievements."]]},
  skills: {label: "Skills", heading: "Skills", type: "text", hint: "Separate skills with commas or new lines. Use relevant, truthful keywords."},
  projects: {label: "Projects", heading: "Projects", type: "collection", itemName: "project", fields: [
    ["title","Project name","text","e.g. Inventory management platform"], ["role","Role or technologies","text","e.g. Python, FastAPI, React"], ["url","Project link","url","https://..."], ["description","Project outcomes","textarea","One bullet per line. Explain what you built and its impact."]]},
  certifications: {label: "Certifications", heading: "Certifications", type: "collection", itemName: "certification", fields: [
    ["title","Certification","text","e.g. AWS Certified Developer"],["issuer","Issuer","text","e.g. AWS"],["date","Date","text","e.g. Jun 2025"],["url","Credential link","url","https://..."]]},
  languages: {label: "Languages", heading: "Languages", type: "collection", itemName: "language", fields: [["title","Language","text","e.g. English"],["level","Proficiency","text","e.g. Professional working proficiency"]]},
  additional: {label: "Additional information", heading: "Additional Information", type: "collection", itemName: "item", fields: [["title","Title","text","e.g. Volunteer work"],["description","Details","textarea","Add relevant interests, awards, or volunteer experience."]]}
};
export const templates = [
  {id:"classic",name:"Classic",description:"Traditional • balanced",style:"Traditional",font:"Arial",accent:"#172554",fontSize:10.5,margin:15,gap:13,lineHeight:1.35},
  {id:"modern",name:"Modern",description:"Bold • understated",style:"Modern",font:"Arial",accent:"#0f766e",fontSize:10.5,margin:15,gap:12,lineHeight:1.35},
  {id:"editorial",name:"Editorial",description:"Serif • refined",style:"Editorial",font:"Georgia",accent:"#292524",fontSize:10.5,margin:17,gap:13,lineHeight:1.4},
  {id:"compact",name:"Compact",description:"Dense • efficient",style:"Compact",font:"Arial",accent:"#334155",fontSize:10,margin:12,gap:9,lineHeight:1.25},
  {id:"executive",name:"Executive",description:"Formal • confident",style:"Executive",font:"Cambria",accent:"#163b5b",fontSize:11,margin:16,gap:13,lineHeight:1.35},
  {id:"minimal",name:"Minimal",description:"Clean • monochrome",style:"Minimal",font:"Arial",accent:"#18181b",fontSize:10.5,margin:18,gap:15,lineHeight:1.4}
];
export const fonts = ["Arial","Calibri","Cambria","Georgia","Times New Roman","Verdana"];
export const colorPresets = ["#172554","#0f766e","#334155","#1f2937","#713f12","#7f1d1d","#18181b"];
export const keys = Object.keys(sectionDefs);
export const defaultOrder = ["summary","experience","education","skills","projects","certifications","languages","additional"];
export const personalFields = [
 ["name","Full name","text","e.g. Alex Morgan"],["headline","Professional title","text","e.g. Product Designer"],["email","Email address","email","name@example.com"],["phone","Phone number","tel","+91 98765 43210"],["location","Location","text","City, Country"],["website","Portfolio / website","url","https://..."],["linkedin","LinkedIn profile","url","https://linkedin.com/in/..."],["github","GitHub profile","url","https://github.com/..."]
];
export const defaultSettings = {template:"classic",accent:"#172554",font:"Arial",fontSize:10.5,margin:15,gap:13,lineHeight:1.35,pageSize:"A4"};
export const str = v => typeof v === "string" ? v.slice(0,16000) : "";
const validColor = v => typeof v==="string" && /^#[0-9a-f]{6}$/i.test(v);
const clamp=(v,min,max,fallback)=>typeof v === "number" && Number.isFinite(v) ? Math.max(min,Math.min(max,v)) : fallback;
export const esc = v => String(v??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const lines = v=>str(v).split(/\r?\n/).map(s=>s.trim().replace(/^[•\-–]\s+/,"")).filter(Boolean);
export const skillsList = v=>str(v).split(/[,\n]/).map(s=>s.trim()).filter(Boolean);
export const getTemplate = id => templates.find(t=>t.id===id) || templates[0];
export const initialEntry = key => Object.fromEntries(sectionDefs[key].fields.map(([field])=>[field,""]));
export const hasEntry = entry=>Object.values(entry||{}).some(v=>typeof v==="string"&&v.trim());
export const hasContent = (data,key)=>sectionDefs[key].type==="text" ? !!data[key].trim() : data[key].some(hasEntry);
export function createBlank(){
  return {version:VERSION,documentName:"My resume",personal:Object.fromEntries(personalFields.map(([k])=>[k,""])),summary:"",experience:[],education:[],skills:"",projects:[],certifications:[],languages:[],additional:[],order:[...defaultOrder],hidden:[],settings:{...defaultSettings},example:false};
}
export function createDemo(){
  const d=createBlank(); return {...d,documentName:"Example resume",example:true,personal:{name:"Alex Morgan",headline:"Software Engineer",email:"alex.morgan@example.com",phone:"+1 555 010 2030",location:"Austin, TX",linkedin:"https://linkedin.com/in/example-profile",website:"",github:"https://github.com/example-profile"},summary:"Software engineer with 4 years of experience building reliable web applications and APIs. Skilled in Python, TypeScript, SQL, and cross-functional collaboration. Focused on improving performance, quality, and customer outcomes.",experience:[
    {title:"Software Engineer",company:"Harbor Labs",location:"Austin, TX",start:"Apr 2023",end:"Present",description:"Designed and delivered REST APIs supporting over 20,000 monthly active users.\nReduced average API response time by 30% through caching and database optimization.\nCollaborated with product and QA teams to improve release reliability."},
    {title:"Associate Developer",company:"Northstar Solutions",location:"Remote",start:"Jun 2021",end:"Mar 2023",description:"Developed reusable frontend components in TypeScript and improved test coverage.\nAutomated weekly reporting workflows, saving 5 hours of manual work each week."}
  ],education:[{degree:"B.S. in Computer Science",institution:"Westbridge University",location:"",start:"2017",end:"2021",description:""}],skills:"Python, TypeScript, React, SQL, REST APIs, Git, Docker, Automated Testing",projects:[{title:"TaskFlow",role:"Python, FastAPI, React",url:"",description:"Built a workflow management application with role-based permissions and a searchable task dashboard."}],certifications:[],languages:[],additional:[]};
}
export function normalize(input){
  if(!input || typeof input!=="object" || Array.isArray(input)) throw new Error("Invalid resume file");
  if(input.version!==VERSION || !input.personal || typeof input.personal!=="object" || !input.settings || typeof input.settings!=="object") throw new Error("This file is not a supported ResumeKit backup.");
  const d=createBlank();
  d.documentName=str(input.documentName).slice(0,80)||d.documentName;
  d.example=Boolean(input.example);
  for(const [key] of personalFields) d.personal[key]=str(input.personal[key]);
  for(const key of keys){
    const def=sectionDefs[key];
    if(def.type==="text") d[key]=str(input[key]);
    else if(Array.isArray(input[key])) d[key]=input[key].slice(0,100).filter(v=>v&&typeof v==="object").map(v=>Object.fromEntries(def.fields.map(([field])=>[field,str(v[field])])));
  }
  const order=Array.isArray(input.order)?[...new Set(input.order.filter(k=>keys.includes(k)))]:[];
  d.order=[...order,...keys.filter(k=>!order.includes(k))];
  d.hidden=Array.isArray(input.hidden)?[...new Set(input.hidden.filter(k=>keys.includes(k)))]:[];
  const s=input.settings;
  const template=getTemplate(s.template);
  d.settings={template:template.id,accent:validColor(s.accent)?s.accent:template.accent,font:fonts.includes(s.font)?s.font:template.font,fontSize:clamp(s.fontSize,9,13,template.fontSize),margin:clamp(s.margin,10,25,template.margin),gap:clamp(s.gap,6,22,template.gap),lineHeight:clamp(s.lineHeight,1.15,1.65,template.lineHeight),pageSize:s.pageSize==="Letter"?"Letter":"A4"};
  return d;
}
export function chooseTemplate(data,id){
  const t=getTemplate(id); data.settings={...data.settings,template:t.id,accent:t.accent,font:t.font,fontSize:t.fontSize,margin:t.margin,gap:t.gap,lineHeight:t.lineHeight}; return data;
}
export function safeURL(v){
  const s=str(v).trim();
  if(!s)return "";
  try { const u=new URL(s.includes("://")?s:"https://"+s); return ["https:","http:"].includes(u.protocol)&&u.hostname.includes(".")?u.href:""; } catch {return "";}
}
export function dateRange(start,end){return [str(start).trim(),str(end).trim()].filter(Boolean).join(" – ");}
export function getEntryDetails(key,e){
  const join=(...parts)=>parts.map(str).map(s=>s.trim()).filter(Boolean).join(" | ");
  switch(key){
    case "experience":return {title:e.title,meta:join(e.company,e.location),date:dateRange(e.start,e.end),description:e.description};
    case "education":return {title:e.degree,meta:join(e.institution,e.location),date:dateRange(e.start,e.end),description:e.description};
    case "projects":return {title:e.title,meta:e.role,link:e.url,description:e.description};
    case "certifications":return {title:e.title,meta:e.issuer,date:e.date,link:e.url};
    case "languages":return {title:e.title,meta:e.level};
    default:return {title:e.title,description:e.description};
  }
}
export function visibleSections(d){return d.order.filter(k=>!d.hidden.includes(k)&&hasContent(d,k));}
export function plainText(d){
  const p=d.personal; const out=[p.name,p.headline,[p.email,p.phone,p.location,p.website,p.linkedin,p.github].filter(Boolean).join(" | ")].filter(s=>s&&s.trim());
  for(const k of visibleSections(d)){
    out.push("",sectionDefs[k].heading);
    if(k==="summary")out.push(d.summary.trim());
    else if(k==="skills")out.push(skillsList(d.skills).join(", "));
    else for(const e of d[k].filter(hasEntry)){
      const item=getEntryDetails(k,e);
      out.push(...[item.title,item.meta,item.date,item.link].filter(s=>s&&s.trim()));
      out.push(...lines(item.description).map(l=>"- "+l));
    }
  }
  return out.join("\n");
}
export function contrastOnWhite(hex){
  if(!validColor(hex))return 0;
  const c=hex.slice(1).match(/../g).map(s=>parseInt(s,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return 1.05/(0.2126*c[0]+0.7152*c[1]+0.0722*c[2]+0.05);
}
export function atsChecks(d){
  const active=k=>!d.hidden.includes(k);
  const p=d.personal,s=d.settings;
  const activeWork=active("experience")?d.experience.filter(hasEntry):[];
  const activeEdu=active("education")?d.education.filter(hasEntry):[];
  const activeProjects=active("projects")?d.projects.filter(hasEntry):[];
  const allLinks=[p.website,p.linkedin,p.github,...(active("projects")?d.projects.map(e=>e.url):[]),...(active("certifications")?d.certifications.map(e=>e.url):[])].filter(s=>s&&s.trim());
  const validEmail=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim());
  const validPhone=p.phone.replace(/\D/g,"").length>=7;
  const checks=[
    {title:"Single-column layout",pass:true,detail:"All six templates use a linear text reading order."},
    {title:"Standard section headings",pass:true,detail:"Sections use familiar recruitment headings."},
    {title:"Text-first design",pass:true,detail:"No images, skill bars or layout tables are used in your CV."},
    {title:"Name and contact details",pass:!!p.name.trim()&&validEmail&&validPhone,detail:"Include your full name, valid email address and phone number.",target:"personal"},
    {title:"Readable typography",pass:s.fontSize>=10&&contrastOnWhite(s.accent)>=4.5,detail:"Use at least 10 pt text and a dark, high-contrast accent.",target:"style"},
    {title:"Relevant skills",pass:active("skills")&&skillsList(d.skills).length>=3,detail:"Add at least three genuine, relevant skills.",target:"skills"},
    {title:"Education or experience",pass:activeEdu.length>0||activeWork.length>0||activeProjects.length>0,detail:"Include education, experience or projects relevant to your target role.",target:"education"},
    {title:"Complete entries",pass:activeWork.every(e=>e.title.trim()&&e.company.trim()&&e.start.trim()&&e.end.trim())&&activeEdu.every(e=>e.degree.trim()&&e.institution.trim())&&activeProjects.every(e=>e.title.trim()),detail:"Fill essential names and dates in all visible entries.",target:"experience"},
    {title:"Valid web links",pass:allLinks.every(safeURL),detail:"Use full, valid URLs for profiles and projects.",target:"personal"},
  ];
  if(activeWork.length) checks.push({title:"Evidence of achievements",pass:activeWork.every(e=>lines(e.description).length>0),detail:"Describe responsibilities and genuine achievements in each job.",target:"experience"});
  return checks;
}
