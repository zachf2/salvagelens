/**
 * Nest's default webpack config externalizes every node_modules package.
 * `@salvagelens/shared` is a workspace package whose entry is TypeScript
 * (`export { ..., type HazardTier }`), which Node cannot parse. Bundle it,
 * and map its `.js` import specifiers back to `.ts` sources.
 *
 * @param {import('webpack').Configuration} options
 */
module.exports = function (options) {
  const { mode: _mode, ...rest } = options;
  const externals = Array.isArray(options.externals)
    ? options.externals
    : options.externals
      ? [options.externals]
      : [];

  return {
    ...rest,
    externals: [
      ({ context, request }, callback) => {
        if (
          request === '@salvagelens/shared' ||
          (typeof request === 'string' && request.startsWith('@salvagelens/shared/'))
        ) {
          callback();
          return;
        }

        const external = externals[0];
        if (typeof external === 'function') {
          return external({ context, request }, callback);
        }
        callback();
      },
    ],
    resolve: {
      ...options.resolve,
      extensionAlias: {
        ...(options.resolve && options.resolve.extensionAlias),
        '.js': ['.ts', '.js'],
      },
    },
    module: {
      ...options.module,
      rules: (options.module && options.module.rules ? options.module.rules : []).map(
        (rule) => {
          if (!rule || typeof rule !== 'object' || !('use' in rule) || !rule.use) {
            return rule;
          }
          const uses = Array.isArray(rule.use) ? rule.use : [rule.use];
          const usesTsLoader = uses.some(
            (use) =>
              use &&
              typeof use === 'object' &&
              typeof use.loader === 'string' &&
              use.loader.includes('ts-loader'),
          );
          if (!usesTsLoader) {
            return rule;
          }
          return {
            ...rule,
            exclude: /node_modules[\\/](?!@salvagelens[\\/]shared)/,
          };
        },
      ),
    },
  };
};
