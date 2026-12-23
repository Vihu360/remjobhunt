import assert from "node:assert/strict";
import { test } from "node:test";
import { logoInPage } from "../src/import/logos.ts";

test("finds a company's logo on its careers page", () => {
  const page = "https://jobs.example.com/acme";
  assert.equal(logoInPage(`<script>{"logoSquareImageUrl":"https://cdn.x/logo.png"}</script>`, page), "https://cdn.x/logo.png");
  assert.equal(logoInPage(`<img class="main-header-logo" src="https://cdn.x/a.png">`, page), "https://cdn.x/a.png");
  assert.equal(logoInPage(`<img src="/static/acme.png" alt="Acme logo">`, page), "https://jobs.example.com/static/acme.png");
  assert.equal(logoInPage(`<link rel="apple-touch-icon" href="https://cdn.x/icon.png">`, page), "https://cdn.x/icon.png");
});

test("skips banners and insecure images", () => {
  const page = "https://jobs.example.com/acme";
  assert.equal(logoInPage(`<meta property="og:image" content="https://cdn.x/banner.jpg">`, page), null);
  assert.equal(logoInPage(`<meta property="og:image" content="https://cdn.x/share.png">`, page, { shareImage: true }), "https://cdn.x/share.png");
  assert.equal(logoInPage(`<img class="logo" src="http://cdn.x/a.png">`, page), null);
});
