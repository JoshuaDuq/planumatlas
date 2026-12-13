"""File transfers for the scripts that populate the source caches."""

import urllib.request


def download_file(url, path):
    """Leave the cache path untouched until the transfer finishes."""
    partial = path.with_name(path.name + ".part")
    urllib.request.urlretrieve(url, partial)
    partial.rename(path)
