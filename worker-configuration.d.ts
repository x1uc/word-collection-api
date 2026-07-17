declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    API_ACCOUNTS: string;
  }
}

interface Env extends Cloudflare.Env {}
