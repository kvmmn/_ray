const {chromium}=require('playwright');
const path=require('path');
const fs=require('fs');
(async()=>{
  const scale=+process.argv[2]||1;
  const outDir=path.join(__dirname,'out');fs.mkdirSync(outDir,{recursive:true});
  const b=await chromium.launch();
  const p=await b.newPage({viewport:{width:1080,height:1350},deviceScaleFactor:scale});
  p.on('pageerror',e=>console.log('ERR',e.message));
  await p.goto('file://'+path.join(__dirname,'index.html'));
  await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(400);
  const els=await p.$$('section.s');let i=1;
  for(const e of els){await e.screenshot({path:path.join(outDir,`slide-${String(i).padStart(2,'0')}.png`)});i++}
  if(process.argv[3])await p.screenshot({path:process.argv[3],fullPage:true});
  await b.close();
})();
