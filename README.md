# Brothforge Workshop · Mechanical Dial

[简体中文](README.zh-CN.md)

`@brothforge/dsh-dial` · Local open-source candidate v1.0.0 for DeepSeek Harness (DSH).

The Workshop instrument uses the original six vector layers and mineral image. Drag the collar or the mounted card to turn it, or use the arrow keys and Home. Select Settings to turn it to the top and reveal the preview card. Select that card to open settings.

## Build and install

```sh
npm ci
npm test
node <workshop-shell-source>/integration/stage-companion.mjs <workshop-shell.tgz> .
npm pack
```

Add the archive through the DSH plugin manager in an isolated Profile. DSH 0.2.2-rc.5 installs third-party bundles disabled. Select **Enable now** after installing. On activation, the bundle uses DSH's manager to install and enable the included Workshop Shell, or reuses the existing shell. The shell stays available when this bundle is disabled or removed. The bundle's native DSH configuration page remains available while enabled.

## License

Software is MIT. Names, marks, and branded visual assets have separate rights. See [LICENSE](LICENSE). The default mineral is generated Workshop artwork. The installer does not bundle fonts, third-party images, or recorded audio.

Bundled images, artwork, branding and audio are not covered by MIT. See the bilingual [bundled asset terms](NOTICE.md).
