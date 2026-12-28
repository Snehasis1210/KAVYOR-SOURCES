/**
 * KAVYOR provider template — movies
 *
 * This file intentionally contains no third-party scraping or stream URLs.
 * Adapt the exported methods to the exact KAVYOR JS runtime contract.
 */
const provider = {
  id: "example-movie",
  name: "Example Movie Provider",
  version: "0.1.0",

  async search(query) {
    if (!query || !query.trim()) return [];
    // TODO: Implement an authorized catalogue/search API.
    return [];
  },

  async getDetail(item) {
    // TODO: Return normalized movie metadata.
    return null;
  },

  async getSources(item) {
    // TODO: Return authorized playback source metadata.
    return [];
  }
};

export default provider;
