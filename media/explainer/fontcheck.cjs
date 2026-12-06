// Audits which real fonts render every piece of text on the poster.
const {chromium}=require('playwright');
const path=require('path');
(async()=>{
  const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1350}});
  await p.goto('file://'+path.join(__dirname,'index.html'));
  await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('DOM.enable');await cdp.send('CSS.enable');
  const {root}=await cdp.send('DOM.getDocument',{depth:-1,pierce:true});
  const totals={};const odd=[];
  const walk=async n=>{
    if(n.nodeType===1&&n.children&&n.children.some(c=>c.nodeType===3&&c.nodeValue.trim())){
      try{const r=await cdp.send('CSS.getPlatformFontsForNode',{nodeId:n.nodeId});
        const txt=n.children.filter(c=>c.nodeType===3).map(c=>c.nodeValue).join('').trim().slice(0,40);
        for(const f of r.fonts){totals[f.familyName]=(totals[f.familyName]||0)+f.glyphCount;if(!/Estedad/i.test(f.familyName))odd.push(`${f.familyName} x${f.glyphCount}: ${txt}`)}}catch(e){}
    }
    for(const c of n.children||[])await walk(c);
  };
  await walk(root);
  console.log('fonts used:',totals);
  console.log(odd.length?'NOT Estedad:\n'+odd.join('\n'):'all text is Estedad');
  await b.close();
})();
