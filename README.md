# KAVYOR-SOURCES

Community-maintained parent repository for independent KAVYOR QuickJS providers.

## Layout

```text
KAVYOR-SOURCES/
├── repository.json
├── manifests/
│   ├── anime.json
│   └── movies.json
├── providers/
│   ├── anime/
│   └── movies/
│       ├── wikimedia-open-cinema.js
│       ├── blender-open-movies.js
│       └── archive-world-cinema.js
├── schemas/
│   ├── repository.schema.json
│   └── provider-manifest.schema.json
└── README.md
```

Every production provider declares an explicit `sha256` checksum and `allowedHosts` allowlist targeting only public, HTTPS-only, legally authorized media APIs.
