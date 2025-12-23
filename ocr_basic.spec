# -*- mode: python ; coding: utf-8 -*-


a = Analysis(
    ['ocr_basic.py'],
    pathex=[],
    binaries=[],
    datas=[],
    hiddenimports=['transformers', 'torch', 'transformers.models', 'transformers.models.auto', 'transformers.models.bert', 'transformers.models.distilbert', 'transformers.models.roberta', 'transformers.pipelines', 'transformers.tokenization_utils', 'transformers.modeling_utils', 'transformers.models.smollm3'],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='ocr_basic',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
