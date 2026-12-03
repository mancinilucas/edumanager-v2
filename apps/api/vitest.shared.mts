import swc from "unplugin-swc";

/**
 * Vite's default transformer (esbuild/Oxc) does not emit decorator metadata,
 * which NestJS dependency injection relies on. SWC is used instead so that
 * `emitDecoratorMetadata` semantics match the production `tsc` build.
 */
export function decoratorMetadataPlugin() {
  return swc.vite({
    module: { type: "es6" },
    jsc: {
      target: "es2023",
      parser: {
        syntax: "typescript",
        decorators: true,
      },
      transform: {
        legacyDecorator: true,
        decoratorMetadata: true,
      },
    },
  });
}
