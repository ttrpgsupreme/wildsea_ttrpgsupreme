# The Wildsea for Foundry Virtual Tabletop

An unofficial, community-maintained edition of the **Wildsea** game system for Foundry VTT. It provides character, ship and hazard sheets, dice pools, shared tracks and a GM tool for importing supported character PDFs. This repository also contains development work that may be newer than the published release.

**Foundry compatibility** — Verified for v14. The system manifest declares support for v13–14. The GM PDF importer requires v14.

## Install from the manifest

Copy this URL into Foundry. It always points to the system manifest attached to the latest published GitHub release.

```text
https://github.com/ttrpgsupreme/wildsea_ttrpgsupreme/releases/latest/download/system.json
```

1. Start Foundry and go to **Setup → Game Systems → Install System**.
2. Paste the entire URL into **Manifest URL** and click **Install**. Foundry reads the manifest and downloads the matching system ZIP.
3. Confirm that **The Wildsea (Unofficial, TTRPG Supreme)** appears under **Game Systems**. Its system ID is `wildsea`.
4. Go to **Game Worlds → Create World**, choose this system, give the world a name and launch it. For an existing Wildsea world, back it up before opening it with a new system version.

The system works on its own. No separate book collection or private module is required. For help with Setup, see [Foundry’s installation walkthrough](https://foundryvtt.com/article/tutorial/).

## Updates and troubleshooting

- **Update an existing installation** — Back up your world, return to **Setup → Game Systems** and use the system’s update control. Check the [release notes](https://github.com/ttrpgsupreme/wildsea_ttrpgsupreme/releases) before upgrading.
- **Check the version** — Open the [latest manifest](https://github.com/ttrpgsupreme/wildsea_ttrpgsupreme/releases/latest/download/system.json) in a browser. It may download as a file. Its `version` identifies the published build and its `download` points to the ZIP. Changes on the main branch become available through the manifest only after a release.
- **Install a specific release** — Open that release, right-click its attached `system.json`, copy the link and use it in **Manifest URL**. A repository page, source archive or ZIP link will not work in that field.
- **Already have another Wildsea installation?** Both editions may use the same `wildsea` ID. Back up your existing system and world before switching. Keep only one system folder with that ID.
- **Manual installation** — Close Foundry. Download the packaged `wildsea-<version>.zip` from [Releases](https://github.com/ttrpgsupreme/wildsea_ttrpgsupreme/releases). Extract it into your Foundry user data folder so the manifest is at `Data/systems/wildsea/system.json`. Restart Foundry and verify the installed version.

## Upgrading from 0.4.1 or earlier

Back up the world and any edited compendiums before updating. Starting with 0.5.0, the public package includes the system code, interface artwork and fonts. It omits the old book-derived character, ship and journal packs. Actor sheets use their own embedded items. Links to the retired packs need an equivalent collection or a new target. Copy any records you rely on into your world before upgrading.

The Shipyard lists accessible designs, fittings and undercrew from the world’s Items directory. Create a world item to make it available for installation. Existing ships keep their installed components. For private imports use only material you have permission to use.

Older public release URLs have been retired. Use the latest manifest above. Contributors working from an older clone should save local edits separately and clone the repository again to avoid reintroducing removed files.

## Crew Deck and charts

Open the compass under Token controls, select a ship and choose **Chart**. Ship owners can mark discoveries, attach notes and Foundry document UUIDs, and record a route. Observers can inspect the chart. All pins and annotations are shared with ship observers, including those in shaded areas. Keep GM secrets elsewhere.


## Credits and rights

**I do not own The Wildsea.** This is an independent fan project. It is not an official product of, or endorsed by, Felix Isaacs, Quillhound Studios, Mythopoeia or Foundry Gaming.

*The Wildsea: RPG*, First Edition © 2022 Felix Isaacs. All rights reserved. Mythopoeia, Inc. published the first edition with Felix Isaacs (Quillhound Studios). The game, setting, text, illustrations, names, logos and trademarks belong to their respective rights holders. See the core rulebook, page 2, for the original publication credits.

Please support the creators through [Mythworks](https://www.myth.works/). Use only materials you are entitled to use. This project grants no permission to redistribute the books, their artwork or extracted content. Keep personal imports and private compendiums out of public repositories and release archives.

The Foundry system manifest credits demondownload, Max Schreifels and Dan Stricoff. Credit for the original code and third-party components remains with their respective authors.

## Reporting issues

[Open an issue](https://github.com/ttrpgsupreme/wildsea_ttrpgsupreme/issues) with your Foundry version, system version, steps to reproduce and any relevant console error. Please omit copyrighted book files, private world data and access credentials.
