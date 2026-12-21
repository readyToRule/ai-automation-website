const {test,expect}=require("@playwright/test");
const target=process.env.QA_TARGET_URL;
test("WEB-001: public page responds and renders",async({page,context})=>{
  const url=new URL(target);
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.search||url.hash) throw new Error("Invalid target configuration");
  await context.route("**/*",route=>{
    const request=route.request();
    const dest=new URL(request.url());
    return dest.origin===url.origin && ["GET","HEAD"].includes(request.method()) ? route.continue():route.abort();
  });
  const response=await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:30000});
  expect(response?.status(),"Document HTTP status").toBeLessThan(400);
  await expect(page.locator("body")).toBeVisible();
  await expect(page).toHaveURL(u=>u.origin===url.origin);
});
test("WEB-002: document has a title",async({page,context})=>{
  const url=new URL(target);
  await context.route("**/*",route=>new URL(route.request().url()).origin===url.origin&&["GET","HEAD"].includes(route.request().method())?route.continue():route.abort());
  await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:30000});
  await expect(page).toHaveTitle(/\S+/);
});
