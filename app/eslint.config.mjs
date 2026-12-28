export default [
    {
        files: ["**/*.js"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "commonjs",
            globals: {
                console: "readonly",
                fetch: "readonly",
                module: "readonly",
                process: "readonly",
                require: "readonly"
            }
        },
        rules: {
            "no-duplicate-imports": "error",
            "no-undef": "error",
            "no-unreachable": "error",
            "no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
            "quotes": ["error", "double"],
            "semi": ["error", "always"]
        }
    }
];
