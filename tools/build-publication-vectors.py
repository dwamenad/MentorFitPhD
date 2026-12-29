"""Fit latent semantic analysis on public work titles and local abstracts only."""
import base64,gzip,json,sqlite3
from pathlib import Path
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.decomposition import TruncatedSVD
from sklearn.preprocessing import normalize
from threadpoolctl import threadpool_limits

def train():
    db=sqlite3.connect('file:.data/mentorfit/researchers.sqlite?mode=ro',uri=True)
    docs=db.execute("""SELECT substr(e.work,22),max(e.title),max(a.abstract)
      FROM evidence e LEFT JOIN article_text a ON e.work=a.work AND datetime(a.expires)>datetime('now')
      WHERE e.work!='' AND e.title!='' AND datetime(e.observed)<=datetime('now') AND datetime(e.expires)>datetime('now')
      GROUP BY e.work ORDER BY e.work""").fetchall()
    assert all(w.startswith('W') and w[1:].isdigit() for w,_,_ in docs)
    vectorizer=TfidfVectorizer(token_pattern=r'(?u)\b[a-z]{2,}\b',strip_accents='unicode',
        stop_words='english',min_df=3,max_df=.25,max_features=32000,ngram_range=(1,2),sublinear_tf=True,dtype=np.float32)
    # Titles have more weight than incidental abstract mentions.
    features=vectorizer.fit_transform(' '.join([title,title,title,abstract or '']) for _,title,abstract in docs)
    svd=TruncatedSVD(n_components=160,random_state=42,n_iter=6)
    with threadpool_limits(limits=3):
        vectors=normalize(svd.fit_transform(features))
    def encode(array):
        return base64.b64encode(array.tobytes(order='C')).decode('ascii')
    # Store document IDs per unigram for independent lexical corroboration.
    postings=features.tocsc()
    postings.sort_indices()
    anchors=[encode(postings.indices[postings.indptr[i]:postings.indptr[i+1]].astype('<u4'))
             if ' ' not in word else '' for i,word in enumerate(vectorizer.get_feature_names_out())]
    model=dict(version=2,anchors=anchors,width=svd.n_components,terms=vectorizer.get_feature_names_out().tolist(),
        stop=sorted(vectorizer.get_stop_words()),idf=encode(vectorizer.idf_.astype('<f4')),
        projection=encode(svd.components_.T.astype('<f4')),works=[w for w,_,_ in docs],
        vectors=encode(np.rint(127*vectors).astype('int8')))
    out=Path('server/faculty/us-vectors.json.gz')
    tmp=out.with_suffix('.tmp')
    tmp.write_bytes(gzip.compress(json.dumps(model,separators=(',',':')).encode(),compresslevel=2,mtime=0))
    tmp.replace(out)
    print(len(docs),'works',sum(bool(a) for _,_,a in docs),'with abstracts',features.shape[1],'terms')
if __name__=='__main__':train()
