#!/usr/bin/env python3
"""Render the reviewed original-writing list and current newsletter links."""
from pathlib import Path
from datetime import date
from html import escape as h
import json
import re
ROOT=Path(__file__).resolve().parents[1]
DATA=json.loads((ROOT/'content/recent-writing.json').read_text())
cards=[]
for work in DATA['works']:
    cards.append('<article class="card" data-tags="'+h(' '.join(work.get('tags',[])))+'"><p class="eyebrow">'+h(date.fromisoformat(work['date']).strftime('%d %B %Y').lstrip('0')+' · '+work['source'])+'</p><h3><a href="'+h(work['url'],quote=True)+'">'+h(work['title'])+'</a></h3><p>'+h(work['description'])+'</p></article>')
issues=''.join('<li><a href="'+h(issue['url'],quote=True)+'">'+h(issue['title'])+'</a> · '+h(date.fromisoformat(issue['date']).strftime('%d %B %Y').lstrip('0'))+'</li>' for issue in DATA['newsletter_issues'])
reviewed=date.fromisoformat(DATA['checked']).strftime('%d %B %Y').lstrip('0')
section='<section class="section alt" id="recent-writing"><div class="wrap"><div class="section-head"><h2>Recent writing</h2><p>A selection from <a href="https://chosen-path.org/">Chosen Path</a> and the <a href="https://stream.syscoi.com/">Systems Community of Inquiry</a>. Updated '+reviewed+'.</p><p><a href="/library/chosen-path/?sort=newest">All Chosen Path posts, newest first</a> · <a href="/library/syscoi/?sort=newest">Latest on SysCoI</a></p></div><div class="grid">'+''.join(cards)+'</div><h3>Recent newsletters</h3><ul>'+issues+'</ul></div></section>'
for relative in ['library/articles-and-essays/index.html','library/index.html']:
    path=ROOT/relative
    text=path.read_text()
    text,count=re.subn(r'<section[^>]*id="recent-writing"[^>]*>.*?</section>',lambda _:section,text,count=1,flags=re.S)
    if not count:
        text=text.replace('</main>',section+'</main>',1)
    path.write_text(text)
print('Maintained',len(cards),'reviewed original works and',len(DATA['newsletter_issues']),'newsletter issues')

