const config = {
    mongodb: {
        url: process.env.MONGO_URL,
        databaseName: "veriWiki",
        options: {}
    },
    migrationsDir: "migrations",
    changelogCollectionName: "changelog",
    migrationFileExtension: ".ts",
    useFileHash: false,
    moduleSystem: "esm"
};

export default config;