const {test,expect}=require("@playwright/test");
const slugs=["fluid","formula","typography","particles","audio","gravity","shader","neural"];
async function open(page,slug){
  await page.goto("/playground/"+slug);
  const shell=page.getByTestId("experiment-workspace");
  await expect(shell).toBeVisible();
  const canvas=shell.locator("canvas");
  await expect.poll(()=>canvas.evaluate(el=>{
    const ctx=el.getContext("2d");
    return !!ctx&&el.width>0&&el.height>0&&ctx.getImageData(Math.floor(el.width/2),Math.floor(el.height/2),1,1).data[3]===255;
  })).toBe(true);
  return {shell,canvas};
}
async function noOverflow(page){
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2)).toBe(true);
}
test("gallery filters, route links and bilingual navigation",async({page})=>{
  await page.goto("/playground");const gallery=page.getByTestId("experiment-gallery");
  await expect(gallery.locator("article")).toHaveCount(8);
  await page.getByRole("button",{name:"Graphics",exact:false}).click();
  await expect(gallery.locator("article")).toHaveCount(3);
  await page.getByRole("button",{name:"All",exact:false}).click();
  await expect(gallery.locator("article")).toHaveCount(8);
  for(const slug of slugs)await expect(gallery.locator('a[href="/playground/'+slug+'"]')).toHaveCount(1);
  await noOverflow(page);
  await page.evaluate(()=>localStorage.setItem("nowheredev-language","th"));
  await page.reload();
  await expect(page.getByRole("heading",{name:"สำรวจตามหมวดหมู่"})).toBeVisible();
  await noOverflow(page);
});
for(const slug of slugs)test(slug+" renders, resets, changes controls and exports PNG",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  const {shell,canvas}=await open(page,slug);
  await noOverflow(page);
  await shell.getByRole("button",{name:"Randomize",exact:true}).click();
  await shell.getByRole("button",{name:"Reset",exact:true}).click();
  await expect.poll(()=>canvas.evaluate(el=>el.getContext("2d").getImageData(0,0,1,1).data[3])).toBe(255);
  await shell.getByRole("button",{name:"Export PNG",exact:true}).click();
  const link=shell.getByRole("link",{name:"Download export"});
  await expect(link).toBeVisible();
  const metadata=await link.evaluate(async el=>{
    const blob=await (await fetch(el.href)).blob();
    return {type:blob.type,size:blob.size,signature:Array.from(new Uint8Array(await blob.slice(0,8).arrayBuffer()))};
  });
  expect(metadata.type).toBe("image/png");expect(metadata.size).toBeGreaterThan(100);
  expect(metadata.signature).toEqual([137,80,78,71,13,10,26,10]);
  expect(errors).toEqual([]);
});
test("presets persist, load and delete",async({page})=>{
  const {shell}=await open(page,"typography");
  const text=shell.getByLabel("Your text",{exact:true});
  await text.fill("NOWHERE สวัสดี");
  await shell.getByLabel("Preset name").fill("E2E sample");
  await shell.getByRole("button",{name:"Save",exact:true}).click();
  await page.reload();
  const workspace=page.getByTestId("experiment-workspace");
  await workspace.getByRole("button",{name:"E2E sample",exact:true}).click();
  await expect(workspace.getByLabel("Your text",{exact:true})).toHaveValue("NOWHERE สวัสดี");
  await workspace.getByRole("button",{name:"Delete E2E sample"}).click();
  await expect(workspace.getByRole("button",{name:"E2E sample",exact:true})).toHaveCount(0);
});
test("fullscreen fallback restores keyboard focus and outside inert state",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(document,"fullscreenEnabled",{configurable:true,get:()=>false}));
  const {shell}=await open(page,"formula");
  await shell.getByRole("button",{name:"Fullscreen",exact:true}).click();
  await expect(page.getByRole("dialog",{name:"Expanded experiment workspace"})).toBeVisible();
  expect(await page.evaluate(()=>document.querySelector("header").inert)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(shell.getByRole("button",{name:"Fullscreen",exact:true})).toBeFocused();
  expect(await page.evaluate(()=>document.querySelector("header").inert)).toBe(false);
});
test("reduced motion blocks animation but allows neural epoch step",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  const {shell}=await open(page,"neural");
  await expect(shell.getByRole("button",{name:"Play",exact:true})).toBeDisabled();
  await shell.getByRole("button",{name:"Train 1 epoch"}).click();
  await expect(shell.getByText("1/5000",{exact:true})).toBeVisible();
});
test("gravity pointer tap spawns and cancellation does not spawn",async({page})=>{
  const {shell,canvas}=await open(page,"gravity");
  // Capture the label drawn by the real renderer without replacing its drawing.
  await canvas.evaluate(el=>{const ctx=el.getContext("2d"),original=ctx.fillText.bind(ctx);ctx.fillText=(text,...args)=>{el.dataset.bodyCount=String(text);return original(text,...args);};});
  await shell.getByRole("button",{name:"Interact at center"}).click();
  await expect(canvas).toHaveAttribute("data-body-count","9/60 BODIES");
  await canvas.dispatchEvent("pointerdown",{pointerId:91,button:0,clientX:100,clientY:100});
  await canvas.dispatchEvent("pointercancel",{pointerId:91});
  await expect(canvas).toHaveAttribute("data-body-count","9/60 BODIES");
  await canvas.scrollIntoViewIfNeeded();
  await canvas.tap({position:{x:80,y:80}}).catch(()=>canvas.click({position:{x:80,y:80}}));
  await expect(canvas).toHaveAttribute("data-body-count","10/60 BODIES");
});
for(const slug of slugs)test(slug+" video export is genuine MP4 or explicitly unavailable",async({page})=>{
  const {shell,canvas}=await open(page,slug);
  const supported=await canvas.evaluate(el=>typeof el.captureStream==="function"&&typeof MediaRecorder!=="undefined"&&["video/mp4;codecs=avc1","video/mp4;codecs=avc1.420034","video/mp4"].some(t=>MediaRecorder.isTypeSupported(t)));
  await shell.getByRole("button",{name:"Play",exact:true}).click();
  const record=shell.getByRole("button",{name:"Record video MP4",exact:true});
  if(!supported){await expect(record).toBeDisabled();await expect(shell.getByText("Native MP4 recording unavailable in this browser; PNG remains available.")).toBeVisible();return;}
  await record.click();
  await canvas.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await shell.getByRole("button",{name:"Stop recording",exact:true}).click();
  const link=shell.getByRole("link",{name:"Download export"});
  await expect(link).toBeVisible();
  const data=await link.evaluate(async el=>{
    const b=await(await fetch(el.href)).blob(),v=new DataView(await b.arrayBuffer()),boxes=[];
    for(let i=0;i+8<=v.byteLength;){
      let n=v.getUint32(i),header=8;const type=String.fromCharCode(...Array.from({length:4},(_,j)=>v.getUint8(i+4+j)));
      if(n===1){if(i+16>v.byteLength||v.getUint32(i+8)!==0)break;n=v.getUint32(i+12);header=16;}else if(n===0)n=v.byteLength-i;
      if(n<header||n>v.byteLength-i)break;
      boxes.push(type);i+=n;
    }
    return {type:b.type,size:b.size,name:el.download,boxes};
  });
  expect(data.size).toBeGreaterThan(100);expect(data.type).toBe("video/mp4");expect(data.name).toMatch(/\.mp4$/);
  expect(data.boxes).toEqual(expect.arrayContaining(["ftyp","moov","mdat"]));
});
test("WebM-only capability cannot produce a renamed MP4; PNG remains available",async({page})=>{
  await page.addInitScript(()=>{if(typeof MediaRecorder!=="undefined")MediaRecorder.isTypeSupported=m=>m.startsWith("video/webm");});
  const {shell}=await open(page,"formula");
  await shell.getByRole("button",{name:"Play",exact:true}).click();
  await expect(shell.getByRole("button",{name:"Record video MP4",exact:true})).toBeDisabled();
  await expect(shell.getByText("Native MP4 recording unavailable in this browser; PNG remains available.")).toBeVisible();
  await shell.getByRole("button",{name:"Export PNG",exact:true}).click();
  await expect(shell.getByRole("link",{name:"Download export"})).toHaveAttribute("download",/\.png$/);
});
test("audio microphone permission and reset release real browser fake-device tracks",async({page,browserName,context})=>{
  test.skip(browserName!=="chromium","Fake microphone device configured only for Chromium");
  await context.grantPermissions(["microphone"]);
  await page.addInitScript(()=>{
    const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia=async(...args)=>{const stream=await get(...args);window.__testMic=stream;return stream;};
  });
  const {shell}=await open(page,"audio");
  await shell.getByRole("button",{name:"Enable microphone"}).click();
  await expect(shell.getByText("Microphone active (no speaker monitoring)")).toBeVisible();
  expect(await page.evaluate(()=>window.__testMic.getTracks().every(t=>t.readyState==="live"))).toBe(true);
  await shell.getByRole("button",{name:"Reset",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>window.__testMic.getTracks().every(t=>t.readyState==="ended"))).toBe(true);
});
test("offscreen heavy canvas stops drawing and resumes on return",async({page})=>{
  const {shell,canvas}=await open(page,"fluid");
  await canvas.evaluate(el=>{const c=el.getContext("2d"),draw=c.drawImage.bind(c);el.dataset.draws="0";c.drawImage=(...args)=>{el.dataset.draws=String(Number(el.dataset.draws)+1);return draw(...args);};});
  await shell.getByRole("button",{name:"Play",exact:true}).click();
  await canvas.scrollIntoViewIfNeeded();
  await expect.poll(()=>canvas.evaluate(el=>Number(el.dataset.draws))).toBeGreaterThan(3);
  await page.evaluate(()=>{document.body.style.paddingBottom="1500px";window.scrollTo(0,document.documentElement.scrollHeight);});
  await page.waitForTimeout(500);
  const count=await canvas.evaluate(el=>Number(el.dataset.draws));
  await page.waitForTimeout(500);
  expect(await canvas.evaluate(el=>Number(el.dataset.draws))).toBe(count);
  await canvas.scrollIntoViewIfNeeded();
  await expect.poll(()=>canvas.evaluate(el=>Number(el.dataset.draws))).toBeGreaterThan(count);
});


for(const slug of slugs)test(slug+" immersive fallback fills viewport and hides all workspace settings",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(document,"fullscreenEnabled",{configurable:true,get:()=>false}));
  const {shell,canvas}=await open(page,slug);
  const firstControl=shell.locator("aside input, aside select").first();
  const initialValue=await firstControl.inputValue();
  await canvas.evaluate(el=>el.dataset.identity="same-canvas");
  await shell.getByRole("button",{name:"Fullscreen",exact:true}).click();
  await expect(shell).toHaveAttribute("data-immersive","true");
  await expect(shell.getByRole("button")).toHaveCount(1);
  await expect(shell.getByRole("button",{name:"Exit fullscreen"})).toBeVisible();
  await expect(shell.locator("aside")).toBeHidden();
  await expect(shell.getByRole("button",{name:"Export PNG"})).toHaveCount(0);
  await expect.poll(()=>canvas.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return Math.abs(r.left)<2&&Math.abs(r.top)<2&&Math.abs(r.width-window.innerWidth)<3&&Math.abs(r.height-window.innerHeight)<3;
  })).toBe(true);
  await expect(canvas).toHaveAttribute("data-identity","same-canvas");
  await shell.getByRole("button",{name:"Exit fullscreen"}).click();
  await expect(shell).toHaveAttribute("data-immersive","false");
  await expect(shell.locator("aside")).toBeVisible();
  await expect(firstControl).toHaveValue(initialValue);
  await expect(canvas).toHaveAttribute("data-identity","same-canvas");
  await expect(shell.getByRole("button",{name:"Fullscreen",exact:true})).toBeFocused();
});
test("native fullscreen is canvas-only and exits without resetting canvas",async({page,browserName})=>{
  test.skip(browserName!=="chromium","Native element fullscreen is tested on Chromium; WebKit uses the fallback suite.");
  const {shell,canvas}=await open(page,"formula");
  await canvas.evaluate(el=>el.dataset.identity="native-canvas");
  await shell.getByRole("button",{name:"Play",exact:true}).click();
  await shell.getByRole("button",{name:"Fullscreen",exact:true}).click();
  await expect.poll(()=>shell.evaluate(el=>document.fullscreenElement===el)).toBe(true);
  await expect(shell.getByRole("button")).toHaveCount(1);
  await expect.poll(()=>canvas.evaluate(el=>{const r=el.getBoundingClientRect();return Math.abs(r.width-innerWidth)<3&&Math.abs(r.height-innerHeight)<3&&Math.abs(r.top)<2&&Math.abs(r.left)<2;})).toBe(true);
  await shell.getByRole("button",{name:"Exit fullscreen"}).click();
  await expect.poll(()=>page.evaluate(()=>document.fullscreenElement===null)).toBe(true);
  await expect(shell.getByRole("button",{name:"Pause",exact:true})).toBeVisible();
  await expect(canvas).toHaveAttribute("data-identity","native-canvas");
  await expect(shell.getByRole("button",{name:"Fullscreen",exact:true})).toBeFocused();
});


for(const slug of slugs)test(slug+" RGB palette changes actual canvas pixels and survives fullscreen",async({page,browserName})=>{
  await page.addInitScript(()=>Object.defineProperty(document,"fullscreenEnabled",{configurable:true,get:()=>false}));
  const {shell,canvas}=await open(page,slug);
  const selector=shell.locator("aside select").filter({has:page.locator('option[value="custom"]')});
  await selector.selectOption("custom");
  const primary=shell.getByLabel("Primary color",{exact:true});
  const secondary=shell.getByLabel("Secondary color",{exact:true});
  const background=shell.getByLabel("Background color",{exact:true});
  // Commit native color edits and leave platform-picker focus before scrolling.
  for(const [control,color] of [[primary,"#ff0000"],[secondary,"#00ff00"],[background,"#0000ff"]]){
    await control.fill(color);await expect(control).toHaveValue(color);await control.blur();
  }
  await expect(shell.getByRole("slider",{name:"Primary color R"})).toHaveValue("255");
  await expect.poll(()=>canvas.evaluate(el=>{
    const c=el.getContext("2d"),w=el.width,h=el.height,d=c.getImageData(0,0,w,h).data;
    let count=0;for(let i=0;i<d.length;i+=4)if(d[i]===0&&d[i+1]===0&&d[i+2]===255&&d[i+3]===255)count++;
    return count/(w*h);
  })).toBeGreaterThan(0.1);
  const fullscreen=shell.getByRole("button",{name:"Fullscreen",exact:true});
  await fullscreen.scrollIntoViewIfNeeded();
  await expect(fullscreen).toBeInViewport();
  if(browserName==="webkit")await fullscreen.tap();else await fullscreen.click();
  await expect(shell).toHaveAttribute("data-immersive","true");
  await expect(shell.locator("aside")).toBeHidden();
  await expect(primary).toBeHidden();
  await shell.getByRole("button",{name:"Exit fullscreen"}).click();
  await expect(shell).toHaveAttribute("data-immersive","false");
  await expect(primary).toBeVisible();
  await expect(primary).toHaveValue("#ff0000");
  await expect(secondary).toHaveValue("#00ff00");
  await expect(background).toHaveValue("#0000ff");
});
test("RGB preset persists and RGB slider updates native picker",async({page})=>{
  const {shell}=await open(page,"formula");
  await shell.locator("aside select").filter({has:page.locator('option[value="custom"]')}).selectOption("custom");
  const primary=shell.getByLabel("Primary color",{exact:true});
  await primary.fill("#123456");
  const red=shell.getByRole("slider",{name:"Primary color R"});
  await red.fill("255");
  await expect(primary).toHaveValue("#ff3456");
  await shell.getByLabel("Preset name").fill("RGB E2E");
  await shell.getByRole("button",{name:"Save",exact:true}).click();
  await page.reload();
  await shell.getByRole("button",{name:"RGB E2E",exact:true}).click();
  await expect(primary).toHaveValue("#ff3456");
});


test("gravity Matter.js moves bodies, retains capacity and resets without recreating the canvas",async({page})=>{
  const {shell,canvas}=await open(page,"gravity");
  await canvas.evaluate(el=>{
    el.dataset.identity="gravity-g01";
    const c=el.getContext("2d"),arc=c.arc.bind(c),clear=c.fillRect.bind(c),fill=c.fillText.bind(c);
    let first=true;
    c.fillRect=(...args)=>{first=true;return clear(...args);};
    c.arc=(x,y,...args)=>{if(first){first=false;el.dataset.firstBody=JSON.stringify([x,y]);}return arc(x,y,...args);};
    c.fillText=(text,...args)=>{if(String(text).endsWith(" BODIES"))el.dataset.bodyCount=String(text);return fill(text,...args);};
  });
  await shell.getByRole("button",{name:"Interact at center"}).click();
  await expect(canvas).toHaveAttribute("data-body-count","9/60 BODIES");
  await expect.poll(()=>canvas.getAttribute("data-first-body")).not.toBeNull();
  const before=JSON.parse(await canvas.getAttribute("data-first-body"));
  await shell.getByRole("button",{name:"Play",exact:true}).click();
  await expect(canvas).toBeInViewport({ratio:0.25});
  await expect.poll(async()=>{
    const raw=await canvas.getAttribute("data-first-body");
    if(!raw)return 0;
    const [x,y]=JSON.parse(raw);
    return Math.hypot(x-before[0],y-before[1]);
  }).toBeGreaterThan(2);
  await expect(canvas).toHaveAttribute("data-body-count","9/60 BODIES");
  await shell.getByRole("button",{name:"Pause",exact:true}).click();
  await shell.getByRole("button",{name:"Reset",exact:true}).click();
  await expect(canvas).toHaveAttribute("data-body-count","8/60 BODIES");
  await expect(canvas).toHaveAttribute("data-identity","gravity-g01");
  await expect(shell.getByRole("button",{name:"Play",exact:true})).toBeVisible();
});

test("gravity multiplication fills user cap from real bounces and preserves count through fullscreen",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(document,"fullscreenEnabled",{configurable:true,get:()=>false}));
  const {shell,canvas}=await open(page,"gravity");
  await canvas.evaluate(el=>{
    const ctx=el.getContext("2d"),original=ctx.fillText.bind(ctx),clear=ctx.fillRect.bind(ctx);
    ctx.fillRect=(...args)=>{delete el.dataset.population;return clear(...args);};
    ctx.fillText=(text,...args)=>{
      if(String(text).endsWith(" BODIES"))el.dataset.population=String(text);
      if(String(text).startsWith("SPAWNED "))el.dataset.births=String(text);
      return original(text,...args);
    };
  });
  await shell.getByRole("slider",{name:"Body limit",exact:true}).fill("10");
  const multiply=shell.getByRole("checkbox",{name:"Multiply on collision",exact:true});
  await multiply.scrollIntoViewIfNeeded();
  await expect(multiply).toBeInViewport();
  await multiply.check();
  await expect(multiply).toBeChecked();
  await shell.getByRole("slider",{name:"Spawn chance (%)",exact:true}).fill("100");
  await shell.getByRole("slider",{name:"New bodies per collision",exact:true}).fill("5");
  await shell.getByRole("button",{name:"Play",exact:true}).click();
  await canvas.scrollIntoViewIfNeeded();
  await expect(canvas).toHaveAttribute("data-population","10/10 BODIES",{timeout:20000});
  await expect(canvas).toHaveAttribute("data-births",/SPAWNED 2 \/ GEN 1 \/ LIMIT/);
  await shell.getByRole("button",{name:"Interact at center"}).click();
  await expect(canvas).toHaveAttribute("data-population","10/10 BODIES");
  await shell.getByRole("button",{name:"Fullscreen",exact:true}).click();
  await expect(shell.getByRole("checkbox",{name:"Multiply on collision"})).toBeHidden();
  await expect.poll(()=>canvas.getAttribute("data-population")).toBeNull();
  await shell.getByRole("button",{name:"Exit fullscreen"}).click();
  await expect(canvas).toHaveAttribute("data-population","10/10 BODIES");
  await expect(shell.getByRole("checkbox",{name:"Multiply on collision"})).toBeChecked();
  await shell.getByRole("button",{name:"Reset",exact:true}).click();
  await expect(shell.getByRole("checkbox",{name:"Multiply on collision"})).not.toBeChecked();
  await expect(canvas).toHaveAttribute("data-population","8/60 BODIES");
});

test("G03 shape controls spawn non-circle geometry without changing existing bodies",async({page})=>{
  const {shell,canvas}=await open(page,"gravity");
  await shell.getByLabel("Object shape",{exact:true}).selectOption("star");
  await canvas.evaluate(el=>{const c=el.getContext("2d"),close=c.closePath.bind(c),begin=c.beginPath.bind(c),line=c.lineTo.bind(c);let edges=0;c.beginPath=()=>{edges=0;return begin();};c.lineTo=(...args)=>{edges++;return line(...args);};c.closePath=()=>{if(edges===9)el.dataset.polygon="true";return close();};});
  await shell.getByRole("button",{name:"Interact at center"}).click();
  await expect(canvas).toHaveAttribute("data-polygon","true");
  await shell.getByLabel("Child shape",{exact:true}).selectOption("random");
  await expect(shell.getByLabel("Child shape",{exact:true})).toHaveValue("random");
});

test("G04 world controls change boundary and obstacle geometry without replacing canvas or losing body count",async({page})=>{
  const {shell,canvas}=await open(page,"gravity");
  await canvas.evaluate(el=>{el.dataset.identity="world-g04";const c=el.getContext("2d"),fill=c.fillText.bind(c);c.fillText=(text,...args)=>{if(String(text).endsWith(" BODIES"))el.dataset.worldCount=String(text);return fill(text,...args);};});
  await shell.getByLabel("World boundary",{exact:true}).selectOption("triangle");
  await shell.getByLabel("Obstacle layout",{exact:true}).selectOption("pegs");
  await shell.getByRole("slider",{name:"Gravity direction (°)",exact:true}).fill("90");
  await expect(canvas).toHaveAttribute("data-world-count","8/60 BODIES");
  await expect(canvas).toHaveAttribute("data-identity","world-g04");
  await shell.getByLabel("World boundary",{exact:true}).selectOption("wrap");
  await expect(shell.getByLabel("World boundary",{exact:true})).toHaveValue("wrap");
  await expect(canvas).toHaveAttribute("data-world-count","8/60 BODIES");
});

test("G05 tool selector erases and spawns bodies while preserving canvas",async({page})=>{
  const {shell,canvas}=await open(page,"gravity");
  await canvas.evaluate(el=>{const c=el.getContext("2d"),fill=c.fillText.bind(c);c.fillText=(text,...args)=>{if(String(text).endsWith(" BODIES"))el.dataset.toolCount=String(text);return fill(text,...args);};});
  await shell.getByRole("button",{name:"Interact at center"}).click();
  await expect(canvas).toHaveAttribute("data-tool-count","9/60 BODIES");
  await shell.getByLabel("Interaction tool",{exact:true}).selectOption("erase");
  await shell.getByRole("button",{name:"Interact at center"}).click();
  await expect(canvas).toHaveAttribute("data-tool-count","8/60 BODIES");
  await shell.getByLabel("Interaction tool",{exact:true}).selectOption("spawn");
  await shell.getByRole("button",{name:"Interact at center"}).click();
  await expect(canvas).toHaveAttribute("data-tool-count","9/60 BODIES");
});

test("G06 visual style changes actual pixels and settings survive fullscreen",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(document,"fullscreenEnabled",{configurable:true,get:()=>false}));
  const {shell,canvas}=await open(page,"gravity");
  const selector=shell.getByLabel("Visual style",{exact:true});
  const sample=()=>canvas.evaluate(el=>{const d=el.getContext("2d").getImageData(0,0,el.width,el.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>180&&d[i+1]>180&&d[i+2]>180)n++;return n;});
  const before=await sample();await selector.selectOption("solid");
  await expect.poll(sample).toBeGreaterThan(before);
  await shell.getByLabel("Color behavior",{exact:true}).selectOption("generation");
  await shell.getByRole("checkbox",{name:"Motion trails",exact:true}).check();
  await shell.getByRole("button",{name:"Fullscreen",exact:true}).click();
  await expect(selector).toBeHidden();
  await shell.getByRole("button",{name:"Exit fullscreen"}).click();
  await expect(selector).toHaveValue("solid");
  await expect(shell.getByLabel("Color behavior",{exact:true})).toHaveValue("generation");
});

test("G07 scenario presets reset world, telemetry updates and remains hidden in immersive mode",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(document,"fullscreenEnabled",{configurable:true,get:()=>false}));
  const {shell}=await open(page,"gravity");
  await shell.getByRole("button",{name:"Multiply on bounce",exact:true}).click();
  await expect(shell.getByRole("checkbox",{name:"Multiply on collision",exact:true})).toBeChecked();
  await expect(shell.getByLabel("World boundary",{exact:true})).toHaveValue("circle");
  await expect(shell.locator('[data-stat="Objects"]')).toHaveText("8/100");
  await shell.getByRole("button",{name:"Step physics",exact:true}).click();
  await shell.getByRole("button",{name:"Fullscreen",exact:true}).click();
  await expect(shell.getByRole("region",{name:"Simulation telemetry"})).toBeHidden();
  await shell.getByRole("button",{name:"Exit fullscreen"}).click();
  await shell.getByRole("button",{name:"Zero gravity",exact:true}).click();
  await expect(shell.getByRole("slider",{name:"Gravity",exact:true})).toHaveValue("0");
  await expect(shell.getByRole("checkbox",{name:"Multiply on collision",exact:true})).not.toBeChecked();
});

test("G08 gravity grouped controls, clean immersive canvas and PNG export",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(document,"fullscreenEnabled",{configurable:true,get:()=>false}));
  const {shell,canvas}=await open(page,"gravity");
  await shell.getByLabel("Render quality",{exact:true}).selectOption("low");
  await shell.getByLabel("Visual style",{exact:true}).selectOption("neon");
  await shell.getByRole("checkbox",{name:"Motion trails",exact:true}).check();
  await canvas.evaluate(el=>{const c=el.getContext("2d"),fill=c.fillText.bind(c),clear=c.fillRect.bind(c);c.fillRect=(...a)=>{el.dataset.hud="hidden";return clear(...a);};c.fillText=(...a)=>{el.dataset.hud="visible";return fill(...a);};});
  await shell.getByRole("button",{name:"Fullscreen",exact:true}).click();
  await expect(shell.getByRole("button")).toHaveCount(1);
  await expect(canvas).toHaveAttribute("data-hud","hidden");
  await shell.getByRole("button",{name:"Exit fullscreen"}).click();
  await expect(shell.getByLabel("Render quality",{exact:true})).toHaveValue("low");
  await shell.getByRole("button",{name:"Export PNG",exact:true}).click();
  await expect(shell.getByRole("link",{name:"Download export"})).toBeVisible();
  await noOverflow(page);
});

test("P02 particle high-density backend respects capacity and exports actual PNG",async({page})=>{
  const {shell,canvas}=await open(page,"particles");
  const gpuAvailable=await page.evaluate(()=>{
    const probe=document.createElement("canvas"),gl=probe.getContext("webgl2");
    if(!gl)return false;gl.getExtension("WEBGL_lose_context")?.loseContext();return true;
  });
  await shell.getByLabel("Particle quality",{exact:true}).selectOption("high");
  await shell.getByRole("slider",{name:"Particles",exact:true}).fill("30000");
  await expect.poll(()=>canvas.getAttribute("data-particle-backend")).toMatch(/^(webgl2|canvas2d)$/);
  const backend=await canvas.getAttribute("data-particle-backend");
  if(gpuAvailable)expect(backend).toBe("webgl2");
  else expect(backend).toBe("canvas2d");
  await expect(canvas).toHaveAttribute("data-particle-count",backend==="webgl2"?"30000":"5000");
  await shell.getByRole("button",{name:"Export PNG",exact:true}).click();
  const link=shell.getByRole("link",{name:"Download export"});
  await expect(link).toBeVisible();
  const data=await link.evaluate(async el=>{
    const blob=await(await fetch(el.href)).blob(),bitmap=await createImageBitmap(blob);
    const c=document.createElement("canvas");c.width=bitmap.width;c.height=bitmap.height;
    const ctx=c.getContext("2d");ctx.drawImage(bitmap,0,0);bitmap.close();
    const d=ctx.getImageData(0,0,c.width,c.height).data;let nonBackground=0;
    for(let i=0;i<d.length;i+=4)if(d[i]>100&&d[i+1]>100&&d[i+2]>100)nonBackground++;
    return {type:blob.type,size:blob.size,nonBackground};
  });
  expect(data.type).toBe("image/png");expect(data.size).toBeGreaterThan(100);expect(data.nonBackground).toBeGreaterThan(10);
  await canvas.evaluate(el=>el.dataset.identity="particle-v2");
  await shell.getByLabel("Render backend",{exact:true}).selectOption("canvas");
  await expect(canvas).toHaveAttribute("data-particle-backend","canvas2d");
  await expect(canvas).toHaveAttribute("data-particle-count","5000");
  await expect(canvas).toHaveAttribute("data-identity","particle-v2");
});
test("P02 forced WebGL2 failure retains RGB canvas fallback",async({page})=>{
  await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==="webgl2"?null:original.call(this,type,...args);};});
  const {shell,canvas}=await open(page,"particles");
  await shell.getByLabel("Particle quality",{exact:true}).selectOption("high");
  await shell.getByRole("slider",{name:"Particles",exact:true}).fill("30000");
  await expect(canvas).toHaveAttribute("data-particle-backend","canvas2d");
  await expect(canvas).toHaveAttribute("data-particle-count","5000");
  await expect(shell.getByTestId("particle-render-status")).toContainText("limited by backend and quality");
});

test("P03 3D formation morphs on the existing canvas with real pixel changes",async({page})=>{
  const {shell,canvas}=await open(page,"particles");
  await shell.getByLabel("Render backend",{exact:true}).selectOption("canvas");
  await canvas.evaluate(el=>el.dataset.identity="particle-3d");
  await shell.getByLabel("Spatial dimension",{exact:true}).selectOption("3d");
  await expect(canvas).toHaveAttribute("data-particle-dimension","3d");
  await shell.getByLabel("Target shape",{exact:true}).selectOption("helix");
  await expect(canvas).toHaveAttribute("data-particle-formation","helix");
  const sample=()=>canvas.evaluate(el=>{const d=el.getContext("2d").getImageData(0,0,el.width,el.height).data;let hash=0;for(let i=0;i<d.length;i+=4)hash=(Math.imul(hash,31)+d[i])|0;return hash;});
  const before=await sample();
  await shell.getByRole("button",{name:"Step particles",exact:true}).click();
  await expect.poll(sample).not.toBe(before);
  await shell.getByRole("button",{name:"Play",exact:true}).click();
  await expect(canvas).toBeInViewport({ratio:0.25});
  await expect(canvas).toHaveAttribute("data-identity","particle-3d");
  await expect(canvas).toHaveAttribute("data-particle-count","1000");
});

test("P04 paused 3D camera navigation, zoom, projection and reset preserve canvas",async({page})=>{
  const {shell,canvas}=await open(page,"particles");
  await shell.getByLabel("Render backend",{exact:true}).selectOption("canvas");
  await shell.getByLabel("Spatial dimension",{exact:true}).selectOption("3d");
  await shell.getByLabel("Navigation mode",{exact:true}).selectOption("orbit");
  await canvas.evaluate(el=>el.dataset.identity="camera-p04");
  const yaw=shell.getByRole("slider",{name:"Camera yaw (°)",exact:true});
  await yaw.fill("90");await expect(canvas).toHaveAttribute("data-camera-yaw","90");
  await shell.getByRole("slider",{name:"Camera zoom",exact:true}).fill("1.5");
  await expect(canvas).toHaveAttribute("data-camera-zoom","1.5");
  await shell.getByLabel("Camera projection",{exact:true}).selectOption("orthographic");
  await expect(canvas).toHaveAttribute("data-camera-projection","orthographic");
  await canvas.scrollIntoViewIfNeeded();
  const box=await canvas.boundingBox();
  // Pointer events are delivered via the same capture path as mouse/touch.
  await canvas.dispatchEvent("pointerdown",{pointerId:51,pointerType:"touch",button:0,clientX:box.x+box.width/2,clientY:box.y+box.height/2,bubbles:true});
  await canvas.dispatchEvent("pointermove",{pointerId:51,pointerType:"touch",clientX:box.x+box.width/2+35,clientY:box.y+box.height/2+10,bubbles:true});
  await canvas.dispatchEvent("pointerup",{pointerId:51,pointerType:"touch",button:0,bubbles:true});
  await expect.poll(async()=>Number(await yaw.inputValue())).toBeGreaterThan(90);
  await canvas.dispatchEvent("wheel",{deltaY:-120,deltaMode:0,bubbles:true,cancelable:true});
  await expect.poll(async()=>Number(await canvas.getAttribute("data-camera-zoom"))).toBeGreaterThan(1.5);
  await shell.getByRole("button",{name:"Reset camera",exact:true}).click();
  await expect(canvas).toHaveAttribute("data-camera-yaw","24");
  await expect(canvas).toHaveAttribute("data-camera-zoom","1");
  await expect(canvas).toHaveAttribute("data-camera-projection","perspective");
  await expect(canvas).toHaveAttribute("data-particle-dimension","3d");
  await expect(canvas).toHaveAttribute("data-identity","camera-p04");
  await expect(canvas).toHaveAttribute("data-particle-count","1000");
});
test("P04 two-pointer pinch in pan mode updates camera and cancels cleanly",async({page})=>{
  const {shell,canvas}=await open(page,"particles");
  await shell.getByLabel("Spatial dimension",{exact:true}).selectOption("3d");
  await shell.getByLabel("Navigation mode",{exact:true}).selectOption("pan");
  await canvas.scrollIntoViewIfNeeded();const b=await canvas.boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
  const event=(kind,id,x,y)=>canvas.dispatchEvent(kind,{pointerId:id,pointerType:"touch",button:0,clientX:x,clientY:y,bubbles:true});
  await event("pointerdown",61,cx-30,cy);await event("pointerdown",62,cx+30,cy);
  await event("pointermove",62,cx+60,cy);
  await expect.poll(async()=>Number(await canvas.getAttribute("data-camera-zoom"))).toBeGreaterThan(1.2);
  await event("pointercancel",61,cx-30,cy);await event("pointercancel",62,cx+60,cy);
  const zoom=await canvas.getAttribute("data-camera-zoom");
  await event("pointermove",62,cx+90,cy);
  await expect(canvas).toHaveAttribute("data-camera-zoom",zoom);
  await shell.getByLabel("Navigation mode",{exact:true}).selectOption("force");
  await shell.getByRole("button",{name:"Interact at center"}).click();
  await expect(canvas).toHaveAttribute("data-camera-zoom",zoom);
});

test("P05 force fields and central gravity work with 3D camera and paused step",async({page})=>{
  const {shell,canvas}=await open(page,"particles");
  await shell.getByLabel("Spatial dimension",{exact:true}).selectOption("3d");
  await shell.getByLabel("Pointer force",{exact:true}).selectOption("vortex");
  await shell.getByLabel("Force falloff",{exact:true}).selectOption("quadratic");
  await shell.getByRole("slider",{name:"Force elevation (°)",exact:true}).fill("90");
  await shell.getByRole("slider",{name:"Central gravity",exact:true}).fill("2");
  await shell.getByRole("button",{name:"Interact at center"}).click();
  await shell.getByRole("button",{name:"Step particles",exact:true}).click();
  await expect(canvas).toHaveAttribute("data-particle-dimension","3d");
  await expect(canvas).toHaveAttribute("data-particle-count","1000");
  await expect(shell.getByLabel("Pointer force",{exact:true})).toHaveValue("vortex");
});

test("P06 persistent force points create, edit, disable, save and reload via local presets",async({page})=>{
  const {shell,canvas}=await open(page,"particles");
  await shell.getByLabel("Spatial dimension",{exact:true}).selectOption("3d");
  const add=shell.getByRole("button",{name:"Add force point",exact:true});
  await add.click();
  await shell.getByLabel("Point force type",{exact:true}).selectOption("vortex");
  await shell.getByRole("slider",{name:"Point Z",exact:true}).fill("0.8");
  await add.click();
  await shell.getByRole("checkbox",{name:"Enable force point",exact:true}).uncheck();
  await expect(canvas).toHaveAttribute("data-force-point-count","2");
  await expect(canvas).toHaveAttribute("data-active-force-point-count","1");
  await shell.getByLabel("Preset name").fill("Force field P06");
  await shell.getByRole("button",{name:"Save",exact:true}).click();
  await page.reload();
  const ws=page.getByTestId("experiment-workspace"),c=ws.locator("canvas");
  await ws.getByRole("button",{name:"Force field P06",exact:true}).click();
  await expect(c).toHaveAttribute("data-force-point-count","2");
  await expect(c).toHaveAttribute("data-active-force-point-count","1");
  await ws.getByLabel("Selected force point",{exact:true}).selectOption("1");
  await expect(ws.getByLabel("Point force type",{exact:true})).toHaveValue("vortex");
  await expect(ws.getByRole("slider",{name:"Point Z",exact:true})).toHaveValue("0.8");
  await ws.getByRole("button",{name:"Remove selected force point",exact:true}).click();
  await expect(c).toHaveAttribute("data-force-point-count","1");
  await ws.getByRole("button",{name:"Clear force points",exact:true}).click();
  await expect(c).toHaveAttribute("data-force-point-count","0");
});
test("P06 eight-point limit and fullscreen hides editor and markers, not forces",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(document,"fullscreenEnabled",{configurable:true,get:()=>false}));
  const {shell,canvas}=await open(page,"particles"),add=shell.getByRole("button",{name:"Add force point",exact:true});
  for(let i=0;i<8;i++)await add.click();
  await expect(add).toBeDisabled();await expect(shell.getByTestId("force-point-count")).toHaveText("8/8");
  await expect(canvas).toHaveAttribute("data-active-force-point-count","8");
  await shell.getByRole("button",{name:"Fullscreen",exact:true}).click();
  await expect(add).toBeHidden();await expect(canvas).toHaveAttribute("data-force-point-markers","0");
  await expect(canvas).toHaveAttribute("data-active-force-point-count","8");
  await shell.getByRole("button",{name:"Exit fullscreen"}).click();
  await expect(canvas).toHaveAttribute("data-force-point-markers","8");
  await noOverflow(page);
});

test("P07 brush, erase, freeze and rebuild modify the existing canvas without resetting it",async({page})=>{
  const {shell,canvas}=await open(page,"particles");
  await shell.getByLabel("Render backend",{exact:true}).selectOption("canvas");
  const tool=shell.getByLabel("Interaction tool",{exact:true}),center=shell.getByRole("button",{name:"Interact at center"});
  await canvas.evaluate(el=>el.dataset.identity="particle-p07");
  await tool.selectOption("brush");await expect(canvas).toHaveAttribute("data-particle-tool","brush");await center.click();
  await expect(canvas).toHaveAttribute("data-particle-count","1064");
  await tool.selectOption("erase");await expect(canvas).toHaveAttribute("data-particle-tool","erase");await center.click();
  await expect.poll(async()=>Number(await canvas.getAttribute("data-particle-count"))).toBeLessThan(1064);
  await shell.getByRole("slider",{name:"Influence radius",exact:true}).fill("0.5");
  await tool.selectOption("freeze");await expect(canvas).toHaveAttribute("data-particle-tool","freeze");await center.click();
  await expect.poll(async()=>Number(await canvas.getAttribute("data-frozen-particles"))).toBeGreaterThan(0);
  await tool.selectOption("rebuild");await expect(canvas).toHaveAttribute("data-particle-tool","rebuild");await center.click();
  await expect(canvas).toHaveAttribute("data-frozen-particles","0");
  await expect(canvas).toHaveAttribute("data-identity","particle-p07");
});
test("P07 on-canvas force point placement, drag, cancel and preset synchronization",async({page})=>{
  const {shell,canvas}=await open(page,"particles");
  await shell.getByLabel("Spatial dimension",{exact:true}).selectOption("3d");
  await shell.getByLabel("Interaction tool",{exact:true}).selectOption("force-point");
  await expect(canvas).toHaveAttribute("data-particle-tool","force-point");
  await shell.getByRole("button",{name:"Interact at center"}).click();
  await expect(canvas).toHaveAttribute("data-force-point-count","1");
  await expect(shell.getByTestId("force-point-count")).toHaveText("1/8");
  const x=shell.getByRole("slider",{name:"Point X",exact:true}),before=Number(await x.inputValue());
  await canvas.scrollIntoViewIfNeeded();const b=await canvas.boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
  const send=(kind,id,xx,yy)=>canvas.dispatchEvent(kind,{pointerId:id,pointerType:"touch",button:0,clientX:xx,clientY:yy,bubbles:true});
  await send("pointerdown",81,cx,cy);await send("pointermove",81,cx+35,cy);await send("pointerup",81,cx+35,cy);
  await expect.poll(async()=>Number(await x.inputValue())).toBeGreaterThan(before);
  await expect(canvas).toHaveAttribute("data-force-point-count","1");
  await send("pointerdown",82,cx-50,cy-50);await send("pointercancel",82,cx-50,cy-50);
  await expect(canvas).toHaveAttribute("data-force-point-count","1");
  await shell.getByLabel("Preset name").fill("P07 canvas force");await shell.getByRole("button",{name:"Save",exact:true}).click();
  await page.reload();const ws=page.getByTestId("experiment-workspace");
  await ws.getByRole("button",{name:"P07 canvas force",exact:true}).click();
  await expect(ws.locator("canvas")).toHaveAttribute("data-force-point-count","1");
  await expect.poll(async()=>Number(await ws.getByRole("slider",{name:"Point X",exact:true}).inputValue())).toBeGreaterThan(before);
});

test("P08 3D particle quality, edited count, grouped settings and fullscreen remain consistent",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(document,"fullscreenEnabled",{configurable:true,get:()=>false}));
  const {shell,canvas}=await open(page,"particles");
  await expect(shell.getByText("Formation & population",{exact:true})).toBeVisible();
  await shell.getByLabel("Spatial dimension",{exact:true}).selectOption("3d");
  await shell.getByLabel("Particle quality",{exact:true}).selectOption("low");
  await shell.getByLabel("Interaction tool",{exact:true}).selectOption("brush");
  await expect(canvas).toHaveAttribute("data-particle-tool","brush");
  await shell.getByRole("button",{name:"Interact at center"}).click();
  await expect(canvas).toHaveAttribute("data-particle-count","1064");
  const backend=await canvas.getAttribute("data-particle-backend");
  await expect(canvas).toHaveAttribute("data-particle-raster-scale",backend==="webgl2"?"0.65":"1");
  await shell.getByRole("button",{name:"Fullscreen",exact:true}).click();
  await expect(shell.getByRole("button")).toHaveCount(1);
  await expect(canvas).toHaveAttribute("data-particle-count","1064");
  await shell.getByRole("button",{name:"Exit fullscreen"}).click();
  await expect(shell.getByLabel("Particle quality",{exact:true})).toHaveValue("low");
  await expect(canvas).toHaveAttribute("data-particle-count","1064");
  await noOverflow(page);
});
test("P08 3D particle presentation exports native MP4 with decodable video when supported",async({page})=>{
  const {shell,canvas}=await open(page,"particles");
  await shell.getByLabel("Spatial dimension",{exact:true}).selectOption("3d");
  await shell.getByLabel("Target shape",{exact:true}).selectOption("torus");
  await shell.getByLabel("Particle quality",{exact:true}).selectOption("low");
  await shell.getByRole("button",{name:"Play",exact:true}).click();
  const record=shell.getByRole("button",{name:"Record video MP4",exact:true});
  const supported=await canvas.evaluate(el=>typeof el.captureStream==="function"&&typeof MediaRecorder!=="undefined"&&["video/mp4;codecs=avc1","video/mp4;codecs=avc1.420034","video/mp4"].some(t=>MediaRecorder.isTypeSupported(t)));
  if(!supported){await expect(record).toBeDisabled();return;}
  await record.click();await canvas.scrollIntoViewIfNeeded();await page.waitForTimeout(1200);
  await shell.getByRole("button",{name:"Stop recording",exact:true}).click();
  const link=shell.getByRole("link",{name:"Download export"});await expect(link).toHaveAttribute("download",/\.mp4$/);
  const video=await link.evaluate(async el=>{
    const v=document.createElement("video");v.muted=true;v.preload="auto";v.playsInline=true;
    try{
      await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error("video load timeout")),8000);v.onloadeddata=()=>{clearTimeout(timer);resolve();};v.onerror=()=>{clearTimeout(timer);reject(Error("MP4 decode error"));};v.src=el.href;});
      const c=document.createElement("canvas");c.width=v.videoWidth;c.height=v.videoHeight;const ctx=c.getContext("2d");ctx.drawImage(v,0,0);
      const data=ctx.getImageData(0,0,c.width,c.height).data;let bright=0;for(let i=0;i<data.length;i+=4)if(data[i]>80&&data[i+1]>80&&data[i+2]>80)bright++;
      return {width:v.videoWidth,height:v.videoHeight,bright};
    }finally{v.pause();v.removeAttribute("src");v.load();}
  });
  expect(video.width).toBeGreaterThan(0);expect(video.height).toBeGreaterThan(0);expect(video.bright).toBeGreaterThan(10);
});

test("playground toggle labels accept touch or mouse and preserve native keyboard toggling",async({page,browserName})=>{
  const {shell}=await open(page,"gravity");
  expect(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
  await shell.getByRole("slider",{name:"Body limit",exact:true}).fill("20");
  const toggle=shell.getByRole("checkbox",{name:"Multiply on collision",exact:true});
  // The inner locator must be relative to each candidate label, not to the workspace.
  const label=shell.locator("label").filter({has:page.getByRole("checkbox",{name:"Multiply on collision",exact:true})});
  await expect(label).toHaveCount(1);
  expect(await toggle.evaluate(el=>Array.from(el.labels??[]).some(label=>label.contains(el)))).toBe(true);
  await expect(toggle).not.toBeChecked();
  await label.scrollIntoViewIfNeeded();
  await expect(toggle).toBeInViewport();
  const text=label.getByText("Multiply on collision",{exact:true});
  if(browserName==="webkit")await text.tap();else await text.click();
  await expect(toggle).toBeChecked();
  await toggle.focus();
  await toggle.press("Space");
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect(toggle).toBeChecked();
  await shell.getByRole("button",{name:"Reset",exact:true}).click();
  await expect(toggle).not.toBeChecked();
  await noOverflow(page);
});
