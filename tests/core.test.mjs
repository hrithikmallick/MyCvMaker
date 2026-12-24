import test from 'node:test';
import assert from 'node:assert/strict';
import {createBlank,createDemo,normalize,chooseTemplate,templates,atsChecks,plainText,safeURL,esc,visibleSections,contrastOnWhite} from '../dist/core.mjs';
test('blank data and demo are complete and versioned',()=>{
  const d=createBlank();assert.equal(d.version,1);assert.equal(d.personal.name,'');
  assert.equal(d.order.length,8);assert.equal(visibleSections(d).length,0);
  const demo=createDemo();assert.equal(demo.example,true);assert.equal(demo.experience.length,2);
});
test('six template changes preserve content and page size',()=>{
  const d=createDemo();d.settings.pageSize='Letter';const before=plainText(d);
  assert.equal(templates.length,6);
  for(const t of templates){chooseTemplate(d,t.id);assert.equal(d.settings.template,t.id);assert.equal(d.settings.pageSize,'Letter');assert.equal(plainText(d),before);}
});
test('backup round trip and unsupported data rejection',()=>{
  const d=createDemo();assert.deepEqual(normalize(JSON.parse(JSON.stringify(d))),d);
  assert.throws(()=>normalize({version:42,personal:{},settings:{}}));
  assert.throws(()=>normalize(null));
});
test('malformed backup is normalized safely',()=>{
  const d=normalize({version:1,personal:{name:"<img onerror=alert(1)>"},settings:{template:"fake",accent:"red",fontSize:1000,margin:-10,font:"unknown"},order:["skills","bad","skills"],hidden:["bad","experience"],experience:[null,{"title":"Engineer","company":23}]});
  assert.equal(d.settings.template,"classic");assert.equal(d.settings.fontSize,13);assert.equal(d.settings.margin,10);
  assert.equal(d.settings.accent,"#172554");assert.equal(d.order[0],"skills");assert.equal(d.order.length,8);assert.deepEqual(d.hidden,["experience"]);
  assert.equal(d.experience[0].company,"");assert.equal(esc(d.personal.name),"&lt;img onerror=alert(1)&gt;");
});
test('plain text reflects section ordering and hiding',()=>{
  const d=createDemo();d.order=["skills",...d.order.filter(k=>k!=="skills")];
  d.hidden=["experience"];const txt=plainText(d);
  assert.ok(txt.indexOf("Skills")<txt.indexOf("Summary"));assert.ok(!txt.includes("Harbor Labs"));
  assert.ok(txt.includes("Alex Morgan"));
});
test('checks flag blank contact, missing skills and poor contrast',()=>{
  const d=createBlank();const result=atsChecks(d);assert.equal(result.find(c=>c.title==="Name and contact details").pass,false);
  d.settings.accent="#ffffff";assert.equal(atsChecks(d).find(c=>c.title==="Readable typography").pass,false);
  assert.equal(contrastOnWhite("#ffffff"),1);
  assert.ok(contrastOnWhite("#172554")>4.5);
});
test('safe URL handling',()=>{
  assert.equal(safeURL("javascript:alert(1)"),"");
  assert.equal(safeURL("https://example.com"),"https://example.com/");
  assert.equal(safeURL("example.com"),"https://example.com/");
});
