import xml.etree.ElementTree as ET

import pytest

from tests.script_support import load_script

references = load_script("fetch_references")


def article_with_notice(kind, citation):
    return ET.fromstring(f"""
        <PubmedArticle><MedlineCitation><CommentsCorrectionsList>
          <CommentsCorrections RefType="{kind}">
            <RefSource>{citation}</RefSource><PMID>123</PMID>
          </CommentsCorrections>
        </CommentsCorrectionsList></MedlineCitation></PubmedArticle>
    """)


def test_a_pubmed_notice_precedes_the_remaining_crossref_updates(monkeypatch):
    article = article_with_notice("ErratumIn", "Journal. 2006 Oct;16(10):1529")
    concern = {"type": "expression of concern", "citation": None, "doi": "10.1/c", "pmid": None}
    erratum = {"type": "erratum", "citation": None, "doi": "10.1/e", "pmid": None}

    def crossref(path, **query):
        if path:
            assert path == "10.1/paper"
            return {"type": "journal-article", "title": ["Paper"], "issued": {"date-parts": [[2006]]}}
        assert query == {"filter": "updates:10.1/paper", "rows": 20}
        return {"items": [
            {"DOI": "10.1/C", "update-to": [{"DOI": "10.1/Paper", "type": "expression of concern"}]},
            {"DOI": "10.1/E", "volume": "16", "page": "1529-1530",
             "update-to": [{"DOI": "10.1/paper", "type": "erratum"}]},
            {"DOI": "10.1/PAPER", "update-to": [{"DOI": "10.1/paper", "type": "new version"}]},
        ]}

    monkeypatch.setattr(references, "crossref", crossref)
    assert references.notices(article, "10.1/paper", "Paper", "1234") == [
        {**erratum, "citation": "Journal. 2006 Oct;16(10):1529", "pmid": "123"}, concern,
    ]
    assert references.crossref_record("10.1/paper")["corrections"] == [concern, erratum]


@pytest.mark.parametrize("matches", [0, 2])
def test_a_notice_needs_exactly_one_matching_doi(monkeypatch, matches):
    article = article_with_notice("RetractionIn", "Journal. 2007;17:3")
    items = [{"DOI": f"10.1/{i}", "volume": "17", "page": "3"} for i in range(matches)]
    monkeypatch.setattr(references, "crossref", lambda *args, **kwargs: {"items": items})
    with pytest.raises(ValueError, match="Cannot resolve the retraction"):
        references.notices(article, None, "Paper", "1234")


@pytest.mark.parametrize("page, resolved", [("1049-1049", True), ("12", False)])
def test_a_doi_printed_in_the_citation_counts_once_crossref_confirms_it(monkeypatch, page, resolved):
    citation = "Journal. 2016 Oct 1;173(10):1049. doi: 10.1/2016.17310correction."
    article = article_with_notice("ErratumIn", citation)

    def crossref(path, **query):
        return {"DOI": "10.1/2016.17310Correction", "volume": "173", "page": page} if path else {"items": []}

    monkeypatch.setattr(references, "crossref", crossref)
    if resolved:
        assert references.notices(article, "10.1/paper", "Paper", "1234") == [
            {"type": "erratum", "citation": citation, "doi": "10.1/2016.17310correction", "pmid": "123"},
        ]
    else:
        with pytest.raises(ValueError, match="Cannot resolve the erratum"):
            references.notices(article, "10.1/paper", "Paper", "1234")


def test_pubmed_keeps_a_partial_date_and_a_collective_author():
    issue = ET.fromstring("<Issue><PubDate><Year>2006</Year><Month>Oct</Month></PubDate></Issue>")
    author = ET.fromstring("<Author><CollectiveName>Study Group</CollectiveName></Author>")
    assert references.pubmed_date(issue) == "2006 Oct"
    assert references.author_name(author) == "Study Group"
