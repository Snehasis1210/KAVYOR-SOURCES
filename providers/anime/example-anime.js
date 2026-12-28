/**
 * KAVYOR provider template — anime
 *
 * This file intentionally contains no third-party scraping or stream URLs.
 * Adapt the exported methods to the exact KAVYOR JS runtime contract.
 */
const provider = {
  id: "example-anime",
  name: "Example Anime Provider",
  version: "0.1.0",

  async search(query) {
    if (!query || !query.trim()) return [];
    // TODO: Implement an authorized catalogue/search API.
    return [];
  },

  async getDetail(item) {
    // TODO: Return normalized anime metadata.
    return null;
  },

  async getEpisodes(item) {
    // TODO: Return normalized episode records.
    return [];
  },

  async getSources(episode) {
    // TODO: Return authorized playback source metadata.
    return [];
  }
};

export default provider;
