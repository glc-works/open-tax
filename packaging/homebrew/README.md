# Homebrew

**Not published yet.** The `glc-works/tap` tap has no `open-tax` formula, so `brew install open-tax` does not work. Use npm. This folder holds the template for the formula.

Once the formula is in the tap, the install will be:

```bash
brew tap glc-works/tap
brew install open-tax
```

`brew tap glc-works/tap` clones [glc-works/homebrew-tap](https://github.com/glc-works/homebrew-tap), and the formula there is `Formula/open-tax.rb`. This directory is the template for that file. Homebrew does not read it from the open-tax checkout.

The command needs Node.js 20 or newer. The formula depends on Homebrew's `node`.

## Publishing a formula update

1. Push a tag `vX.Y.Z` that matches `version` in `packages/open-tax/package.json`. [`.github/workflows/release.yml`](../../.github/workflows/release.yml) publishes to npm, then attaches `open-tax-X.Y.Z.tgz` and `SHA256SUMS` to the GitHub release.
2. Copy [`open-tax.rb`](open-tax.rb) to `Formula/open-tax.rb` in `glc-works/homebrew-tap`.
3. Point `url` at the release asset:

   ```
   https://github.com/glc-works/open-tax/releases/download/vX.Y.Z/open-tax-X.Y.Z.tgz
   ```

   The asset is the `npm pack` tarball, so `npm install` inside the formula installs the packed package and its `open-tax` bin.
4. Set `sha256` to the digest printed in `SHA256SUMS`. The all-zero digest in the template is a placeholder.
5. In the tap, run `brew install --build-from-source glc-works/tap/open-tax` and `brew test glc-works/tap/open-tax`.
6. Add the install lines to both READMEs of this repository, and remove the note at the top of this file.

`brew test` runs `open-tax --version` and `open-tax --help`.
