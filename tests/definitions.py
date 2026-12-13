"""Temporary layer definitions for validation tests."""

import yaml


def read_changed_definition(layer, path, change):
    """Apply one test's edits to a fresh YAML document and run the layer's reader."""
    document = yaml.safe_load(layer.DEFINITION.read_text())
    change(document)
    path.write_text(yaml.safe_dump(document, allow_unicode=True))
    return layer.read_definition(path)
