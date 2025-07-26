const path = require('path');

module.exports = {
  mode: 'production',
  entry: './content.js',
  output: {
    filename: 'content-bundle.js',
    path: path.resolve(__dirname, ''),
  },
  resolve: {
    fallback: {
      fs: false, // tesseract.js sometimes tries to use fs
      path: require.resolve('path-browserify'),
    },
  },
}; 