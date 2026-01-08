declare module 'cloudscraper' {
  interface CloudscraperOptions {
    url: string;
    headers?: Record<string, string>;
    json?: object;
    body?: string;
    method?: string;
  }

  type Callback = (error: Error | null, response: any, body: any) => void;

  function get(options: CloudscraperOptions | string, callback: Callback): void;
  function post(options: CloudscraperOptions, callback: Callback): void;

  export = {
    get,
    post,
  };
}
