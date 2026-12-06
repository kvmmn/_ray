// Renders the explainer poster to media/ray-explained.jpg source PNG.
// Usage: node media/explainer/render.cjs [scale] [out.png]
const {chromium}=require('playwright');
const path=require('path');
(async()=>{
  const scale=+process.argv[2]||2;
  const out=process.argv[3]||path.join(__dirname,'ray-explained.png');
  const b=await chromium.launch();
  const p=await b.newPage({viewport:{width:1080,height:1000},deviceScaleFactor:scale});
  p.on('pageerror',e=>console.log('ERR',e.message));
  await p.goto('file://'+path.join(__dirname,'index.html'));
  await p.evaluate(()=>document.fonts.ready);
  await p.waitForTimeout(500);
  await p.screenshot({path:out,fullPage:true});
  await b.close();
  console.log('wrote',out);
})();
