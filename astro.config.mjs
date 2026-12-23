// @ts-check
import { execSync } from 'node:child_process';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

const branchName = execSync('git rev-parse --abbrev-ref HEAD').toString().trim();
const commitHash = execSync('git rev-parse HEAD').toString().trim();
const isStaging = (() => {
  try {
    execSync("git diff --cached --quiet", { stdio: "ignore" });
    return true;
  } catch (err) {
    // @ts-expect-error
    if (err.status === 1) return true;
    throw err;
  }
})();

// https://astro.build/config
export default defineConfig({
  site: 'https://khaomi.dev',
  integrations: [sitemap()],

  vite: {
    define: {
      __GITHUB_REPOSITORY__: JSON.stringify('khaomi/website-experimentation'),
      __BRANCH_NAME__: JSON.stringify(branchName),
      __COMMIT_HASH__: JSON.stringify(commitHash),
      __IS_STAGING__: JSON.stringify(isStaging),
    },
  },
});