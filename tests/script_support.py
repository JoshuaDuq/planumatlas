"""Load the command-line scripts in isolation for unit tests."""

import importlib.util

from brain_model.sources import ROOT


def load_script(name):
    """Create a fresh module each time so tests can patch its globals independently."""
    spec = importlib.util.spec_from_file_location(name, ROOT / f"scripts/{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module
