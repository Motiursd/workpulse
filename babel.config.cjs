module.exports = {
  presets: [
    [
      "@babel/preset-env",
      {
        targets: { node: "current" }
      }
    ],
    [
      "@babel/preset-react",
      {
        runtime: "automatic"
      }
    ]
  ],
  plugins: [
    function ({ types: t }) {
      return {
        visitor: {
          MemberExpression(path) {
            if (
              path.node.object &&
              path.node.object.type === "MetaProperty" &&
              path.node.object.meta &&
              path.node.object.meta.name === "import" &&
              path.node.object.property &&
              path.node.object.property.name === "meta" &&
              path.node.property &&
              path.node.property.name === "env"
            ) {
              const fallback = t.memberExpression(
                t.identifier("globalThis"),
                t.identifier("__VITE_META_ENV__")
              );
              const envExpr = t.logicalExpression(
                "||",
                fallback,
                t.memberExpression(t.identifier("process"), t.identifier("env"))
              );
              path.replaceWith(envExpr);
            }
          }
        }
      };
    }
  ]
};
