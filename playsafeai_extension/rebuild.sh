#!/bin/bash
# Rebuild script for SafePlayAI Extension

echo "🔨 Rebuilding SafePlayAI Extension..."
cd "$(dirname "$0")"

# Remove old bundle
rm -f content-bundle.js

# Build new bundle
echo "📦 Running webpack..."
npx webpack --mode production

if [ -f content-bundle.js ]; then
    SIZE=$(stat -f%z content-bundle.js 2>/dev/null || stat -c%s content-bundle.js 2>/dev/null || echo "unknown")
    echo "✅ Build successful! Bundle size: $SIZE bytes"
    echo ""
    echo "📝 Next steps:"
    echo "   1. Go to chrome://extensions/"
    echo "   2. Find SafePlayAI extension"
    echo "   3. Click the reload button (🔄)"
    echo "   4. Refresh the gartic.io page"
else
    echo "❌ Build failed! content-bundle.js not found"
    exit 1
fi
