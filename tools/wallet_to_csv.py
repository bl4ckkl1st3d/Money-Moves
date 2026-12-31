"""Convert a saved 'Wallet by BudgetBakers' Records page (.htm) into Money Moves import CSVs.

Usage: python -I wallet_to_csv.py <saved.htm> <output_dir>
Writes records.csv and categories.csv. Parses text only; never executes anything from the page.
"""
import csv
import html
import os
import re
import sys
from collections import Counter
from datetime import datetime
from decimal import Decimal

src, out_dir = sys.argv[1], sys.argv[2]
sys.stdout.reconfigure(encoding='utf-8')
page = open(src, encoding='utf-8', errors='strict').read()

def text(fragment):
    return html.unescape(re.sub(r'<[^>]+>', '', fragment)).replace('\xa0', ' ').strip()

# ---------------------------------------------------------------- category tree (from the Categories filter)
tree = []  # (parent, child)
parent = None
for m in re.finditer(r'<div class="[^"]*mantine-Combobox-(group|option)[^"]*"(.*?)(?=<div class="[^"]*mantine-Combobox-(?:group|option)|$)', page, flags=re.S):
    kind, body = m.group(1), m.group(2)
    names = [text(n) for n in re.findall(r'<span>([^<]*)</span>', body)]
    if not names:
        continue
    if kind == 'group':
        parent = names[0]
    elif 'value="-Category_' in body and parent:
        tree.append((parent, names[0]))
parent_of = {child: p for p, child in tree}

# ---------------------------------------------------------------- records (desktop row variant only; each record is rendered twice)
MONEY = re.compile(r'^(-?)₱([\d,]+\.\d{2})$')
STAMP = re.compile(r'(\d{2}/\d{2}/\d{4} \d{1,2}:\d{2} [AP]M)')
rows = []
for chunk in page.split('grid-cols-record-row-withCheckbox hidden md:grid')[1:]:
    row = chunk.split('grid-cols-record-row')[0]
    p = [text(x) for x in re.findall(r'<p\b[^>]*>(.*?)</p>', row, flags=re.S)]
    category, account, note, amount_txt = p[0], p[2], p[3], p[4]
    m = MONEY.match(amount_txt)
    if not m:
        sys.exit(f'Unexpected amount {amount_txt!r} in row {p[:6]}')
    stamp = STAMP.search(row)
    if not stamp:
        sys.exit(f'No timestamp in row {p[:6]}')
    when = datetime.strptime(stamp.group(1), '%m/%d/%Y %I:%M %p')
    amount = Decimal(m.group(2).replace(',', ''))
    rows.append({'when': when, 'category': category, 'account': account, 'note': note,
                 'signed': -amount if m.group(1) else amount})

print('rows parsed:', len(rows))

# ---------------------------------------------------------------- merge 'Transfer, withdraw' pairs into single transfers
TRANSFER = 'Transfer, withdraw'
out, used = [], set()
for i, r in enumerate(rows):
    if i in used:
        continue
    if r['category'] == TRANSFER:
        match = next((j for j, o in enumerate(rows) if j not in used and j != i and o['category'] == TRANSFER
                      and o['when'] == r['when'] and o['signed'] == -r['signed'] and o['account'] != r['account']), None)
        if match is not None:
            used.update({i, match})
            src_row, dst_row = (r, rows[match]) if r['signed'] < 0 else (rows[match], r)
            out.append({'when': r['when'], 'type': 'transfer', 'amount': abs(r['signed']),
                        'account': src_row['account'], 'to_account': dst_row['account'], 'category': '',
                        'parent_category': '', 'note': src_row['note'] or dst_row['note']})
            continue
        print('WARNING: unpaired transfer row kept as income/expense:', r)
    used.add(i)
    out.append({'when': r['when'], 'type': 'income' if r['signed'] > 0 else 'expense', 'amount': abs(r['signed']),
                'account': r['account'], 'to_account': '', 'category': r['category'],
                'parent_category': parent_of.get(r['category'], ''), 'note': r['note']})

out.sort(key=lambda r: r['when'], reverse=True)

# ---------------------------------------------------------------- checks
net = sum(r['signed'] for r in rows)
unmapped = sorted({r['category'] for r in out if r['category'] and not r['parent_category']})
print('records after merging transfers:', len(out), Counter(r['type'] for r in out))
print('net of all rows: ₱{:,.2f}'.format(net))
print('accounts:', Counter(r['account'] for r in out), '| transfer targets:', Counter(r['to_account'] for r in out if r['to_account']))
print('categories without a parent in the tree:', unmapped or 'none')
odd = [(r['category'], r['type'], str(r['amount'])) for r in out
       if r['type'] in ('income', 'expense') and ((r['parent_category'] == 'Income') != (r['type'] == 'income'))]
print('records whose sign disagrees with their category group:', odd or 'none')

# ---------------------------------------------------------------- write
os.makedirs(out_dir, exist_ok=True)
with open(os.path.join(out_dir, 'records.csv'), 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.writer(f)
    w.writerow(['date', 'time', 'type', 'amount', 'account', 'to_account', 'parent_category', 'category', 'note'])
    for r in out:
        w.writerow([r['when'].strftime('%Y-%m-%d'), r['when'].strftime('%H:%M'), r['type'], f"{r['amount']:.2f}",
                    r['account'], r['to_account'], r['parent_category'], r['category'], r['note']])

with open(os.path.join(out_dir, 'categories.csv'), 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.writer(f)
    w.writerow(['parent_category', 'category', 'kind', 'records'])
    counts = Counter(r['category'] for r in out)
    for p, c in tree:
        w.writerow([p, c, 'income' if p == 'Income' else 'expense', counts.get(c, 0)])

print('wrote', os.path.join(out_dir, 'records.csv'), 'and categories.csv')
