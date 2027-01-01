"""Project university interests, research titles and appointment fields into a shared latent space."""
import json,gzip,base64,os,re
from pathlib import Path
os.environ.update(OPENBLAS_NUM_THREADS='2',OMP_NUM_THREADS='2',VECLIB_MAXIMUM_THREADS='2')
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.decomposition import TruncatedSVD
from sklearn.preprocessing import normalize
from publications import cache
rows=[]
for unit,name,school,profile,listing,checked,source,interests,papers in json.load(open(cache/'documents.json')):
 if not source or not (interests or papers):continue
 content=' '.join([listing[0],*(interests or [])*2,*[p[1] for p in papers or []]])
 rows.append([school+'|'+name+'|'+source,content])
tf=TfidfVectorizer(min_df=2,max_df=.35,sublinear_tf=True,max_features=18000,token_pattern=r'\b[a-z]{2,}\b',strip_accents='unicode',ngram_range=(1,2),stop_words='english')
x=tf.fit_transform([r[1] for r in rows])
width=128
svd=TruncatedSVD(width,n_iter=6,random_state=42)
docs=normalize(svd.fit_transform(x))
encode=lambda a:base64.b64encode(a.tobytes()).decode()
data=dict(width=width,keys=[r[0] for r in rows],terms=tf.get_feature_names_out().tolist(),stop=sorted(tf.get_stop_words()),
 projection=encode((svd.components_.T*tf.idf_[:,None]).astype('<f4')),vectors=encode(np.rint(docs*127).astype('i1')))
Path('server/faculty/us-profile-vectors.json.gz').write_bytes(gzip.compress(json.dumps(data).encode(),mtime=0))
print(x.shape,svd.explained_variance_ratio_.sum())
