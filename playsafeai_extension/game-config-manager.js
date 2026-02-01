// Game Configuration Manager
// Handles loading, saving, and managing game configurations

class GameConfigManager {
    constructor() {
        this.builtInGames = null;
        this.customGames = {};
        this.allGames = {};
    }

    // Initialize - load built-in and custom games
    async init(builtInGames) {
        this.builtInGames = builtInGames;
        await this.loadCustomGames();
        this.mergeGames();
    }

    // Load custom games from storage
    async loadCustomGames() {
        try {
            const result = await chrome.storage.local.get(['customGames']);
            if (result.customGames) {
                this.customGames = result.customGames;
                console.log('[GameConfig] Loaded', Object.keys(this.customGames).length, 'custom games');
            }
        } catch (error) {
            console.error('[GameConfig] Error loading custom games:', error);
            this.customGames = {};
        }
    }

    // Save custom games to storage
    async saveCustomGames() {
        try {
            await chrome.storage.local.set({ customGames: this.customGames });
            this.mergeGames();
            console.log('[GameConfig] Saved custom games');
            return true;
        } catch (error) {
            console.error('[GameConfig] Error saving custom games:', error);
            return false;
        }
    }

    // Merge built-in and custom games
    mergeGames() {
        this.allGames = { ...this.builtInGames };
        
        // Add custom games (custom games override built-in with same key)
        Object.keys(this.customGames).forEach(key => {
            this.allGames[key] = {
                ...this.customGames[key],
                isCustom: true
            };
        });
        
        console.log('[GameConfig] Merged games:', Object.keys(this.allGames).length, 'total');
    }

    // Get all games (built-in + custom)
    getAllGames() {
        return this.allGames;
    }

    // Get a specific game by key
    getGame(key) {
        return this.allGames[key] || null;
    }

    // Add or update a custom game
    async addCustomGame(key, gameConfig) {
        // Validate game config
        const validation = this.validateGameConfig(gameConfig);
        if (!validation.valid) {
            throw new Error('Invalid game config: ' + validation.errors.join(', '));
        }

        this.customGames[key] = {
            ...gameConfig,
            isCustom: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        await this.saveCustomGames();
        return true;
    }

    // Remove a custom game
    async removeCustomGame(key) {
        if (this.customGames[key]) {
            delete this.customGames[key];
            await this.saveCustomGames();
            return true;
        }
        return false;
    }

    // Validate game configuration
    validateGameConfig(config) {
        const errors = [];

        if (!config.name || typeof config.name !== 'string') {
            errors.push('name is required and must be a string');
        }

        if (!config.urlPatterns || !Array.isArray(config.urlPatterns) || config.urlPatterns.length === 0) {
            errors.push('urlPatterns is required and must be a non-empty array');
        }

        if (!config.chatContainerSelectors || !Array.isArray(config.chatContainerSelectors) || config.chatContainerSelectors.length === 0) {
            errors.push('chatContainerSelectors is required and must be a non-empty array');
        }

        if (!config.messageStructure || typeof config.messageStructure !== 'object') {
            errors.push('messageStructure is required and must be an object');
        } else {
            const structure = config.messageStructure;
            if (!structure.type || !['structured', 'text-based', 'concatenated-text'].includes(structure.type)) {
                errors.push('messageStructure.type must be one of: structured, text-based, concatenated-text');
            }
            if (!structure.containerTag) {
                errors.push('messageStructure.containerTag is required');
            }
        }

        if (!config.systemMessagePatterns || !Array.isArray(config.systemMessagePatterns)) {
            errors.push('systemMessagePatterns is required and must be an array');
        }

        return {
            valid: errors.length === 0,
            errors: errors
        };
    }

    // Export games configuration as JSON
    exportGames() {
        return JSON.stringify({
            builtIn: this.builtInGames,
            custom: this.customGames
        }, null, 2);
    }

    // Import games configuration from JSON
    async importGames(jsonString) {
        try {
            const data = JSON.parse(jsonString);
            if (data.custom && typeof data.custom === 'object') {
                // Validate each game before importing
                for (const [key, game] of Object.entries(data.custom)) {
                    const validation = this.validateGameConfig(game);
                    if (validation.valid) {
                        this.customGames[key] = {
                            ...game,
                            isCustom: true,
                            importedAt: new Date().toISOString()
                        };
                    } else {
                        console.warn(`[GameConfig] Skipping invalid game ${key}:`, validation.errors);
                    }
                }
                await this.saveCustomGames();
                return { success: true, imported: Object.keys(data.custom).length };
            }
            throw new Error('Invalid import format');
        } catch (error) {
            console.error('[GameConfig] Import error:', error);
            return { success: false, error: error.message };
        }
    }

    // Get game configuration template
    getGameTemplate() {
        return {
            name: 'New Game',
            urlPatterns: ['example.com'],
            chatContainerSelectors: [
                'div[class*="chat"]',
                '[id*="chat"]'
            ],
            messageStructure: {
                type: 'structured', // or 'text-based', 'concatenated-text'
                containerTag: 'div',
                messageClass: null, // Optional: class name for message elements
                usernameSelector: 'span[class*="name"], strong, b', // Optional
                messageSelector: 'span[class*="text"], span[class*="message"]', // Optional
                separator: ':' // Optional: for text-based messages
            },
            systemMessagePatterns: [
                'joined', 'left', 'kicked'
            ]
        };
    }
}

// Global instance
const gameConfigManager = new GameConfigManager();





