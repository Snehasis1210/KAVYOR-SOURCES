# KAVYOR-SOURCES

Community-maintained parent repository for KAVYOR JavaScript providers.

> This repository is a starter scaffold. The included providers are examples/templates,
> not production streaming sources. Add only providers and endpoints you are authorized
> to access and distribute.

## Repository layout

```text
KAVYOR-SOURCES/
├── repository.json
├── manifests/
│   ├── anime.json
│   └── movies.json
├── providers/
│   ├── anime/
│   │   └── example-anime.js
│   └── movies/
│       └── example-movie.js
├── schemas/
│   ├── repository.schema.json
│   └── provider-manifest.schema.json
└── README.md
```

## How the index works

`repository.json` is the parent index. It points to category manifests.
Each category manifest lists provider metadata and a relative JavaScript file path.
The KAVYOR app/repository importer must fetch and validate these files before
making a provider available.

## Publishing

1. Create a **public** GitHub repository named `KAVYOR-SOURCES`.
2. Upload the contents of this folder to the repository root.
3. Enable GitHub Pages only if your client requires a hosted static URL; raw GitHub
   URLs can also be used.
4. Replace the example provider with a real, tested implementation that follows
   the exact KAVYOR provider runtime contract.
5. Validate every manifest URL and test search/details/episodes/stream resolution
   in KAVYOR before announcing a release.

## Raw URLs

After publishing, the parent index will be available at:

`https://raw.githubusercontent.com/OWNER/KAVYOR-SOURCES/main/repository.json`

Replace `OWNER` with your GitHub username or organization.

## Compatibility note

The JSON layout here is a clean repository scaffold, not a claim that the current
KAVYOR importer already accepts this exact schema. Before connecting it to the app,
align the field names and provider loading contract with the current native-android
repository importer. Do not paste this URL into KAVYOR until that compatibility
check is complete.
