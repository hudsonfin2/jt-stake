declare module 'puppeteer-extra' {
  import puppeteer from 'puppeteer';

  interface PuppeteerExtra {
    use(plugin: any): PuppeteerExtra;
    launch(options?: puppeteer.LaunchOptions): Promise<puppeteer.Browser>;
  }

  const puppeteerExtra: PuppeteerExtra;
  export default puppeteerExtra;
}

declare module 'puppeteer-extra-plugin-stealth' {
  function StealthPlugin(): any;
  export default StealthPlugin;
}
