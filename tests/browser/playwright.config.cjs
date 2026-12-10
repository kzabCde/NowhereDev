const {defineConfig,devices}=require("@playwright/test");
module.exports=defineConfig({
  testDir:__dirname,
  testMatch:"*.spec.cjs",
  timeout:45000,
  expect:{timeout:12000},
  workers:2,
  retries:0,
  reporter:[["list"],["html",{open:"never",outputFolder:"playwright-report"}]],
  use:{baseURL:"http://127.0.0.1:3100",locale:"en-US",trace:"retain-on-failure",screenshot:"only-on-failure"},
  projects:[
    {name:"desktop-chromium",use:{...devices["Desktop Chrome"],viewport:{width:1440,height:900},launchOptions:{args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]}}},
    {name:"mobile-webkit",use:{...devices["iPhone 13"],locale:"en-US"}}
  ],
  webServer:{command:"npm run start -- --hostname 127.0.0.1 --port 3100",url:"http://127.0.0.1:3100/playground",timeout:120000,reuseExistingServer:false,cwd:require("node:path").resolve(__dirname,"../..")}
});
