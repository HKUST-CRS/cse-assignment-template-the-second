---
# Only `assignmentName` is required; every other field is optional.
# The page title becomes "courseCode assignmentCode - assignmentName", and the
# header shows "courseCode courseName" above "assignmentCode assignmentName".
courseCode: COMP 1023
courseName: Introduction to Python Programming
assignmentCode: Guide
assignmentName: Markdown Feature Showcase

# Shown in the sidebar. `email` and `note` are optional.
maintainers:
  - name: John Doe
    email: john@email.com
    note: Author
  - name: Jane Doe

# Shown in the sidebar, below the maintainers.
pageCreatedBy:
  - name: Jane Doe
    email: jane@email.com

# Shown in the sidebar. A relative `link` into `media/` is a file bundled into
# the page's zip; it must exist.
links:
  - name: Course Homepage
    link: "https://example.com"
    note: An external link opens in a new tab. # `note` is optional
  - name: hello.py
    link: media/hello.py
    note: A bundled download.
---

This page shows every Markdown feature the template supports. Read it next to
its source, `src/content/guide/index.md`, to see how each one is written.

## Headings

The page title above is the only `#` heading; it comes from the frontmatter.
Start your own sections at `##`. Every `##` section is listed in the sidebar,
and its `###` subheadings appear there while you read that section.

### Heading level 3

#### Heading level 4

##### Heading level 5

###### Heading level 6

## Text formatting

### Emphasis

- **Bold** with `**double asterisks**`.
- *Italic* with `*single asterisks*`.
- ***Bold and italic*** with `***triple asterisks***`.
- ~~Strikethrough~~ with `~~double tildes~~`.
- `Inline code` with backticks.
- Combined: **bold with *italic* and ~~strikethrough~~ and `code` inside**.

### Inline HTML

- Keys: press <kbd>Ctrl</kbd> + <kbd>C</kbd> to stop a running program.
- Subscript and superscript: H<sub>2</sub>O, x<sup>2</sup>.
- Highlight: <mark>marked text</mark>.
- A line<br>break inside a paragraph.

### Text colors

Wrap text in a `<span>` with one of these classes. Each color adapts to the
light and dark themes.

- <span class="red">Red</span> — `<span class="red">…</span>`
- <span class="green">Green</span> — `<span class="green">…</span>`
- <span class="blue">Blue</span> — `<span class="blue">…</span>`
- <span class="purple">Purple</span> — `<span class="purple">…</span>`
- <span class="yellow">Yellow</span> — `<span class="yellow">…</span>`
- <span class="gray">Gray</span> — `<span class="gray">…</span>`

### Paragraphs and line breaks

Consecutive lines in the source
are joined into one paragraph.

A blank line starts a new paragraph. End a line with a backslash\
to break the line without starting a new paragraph.

## Links

- An external link opens in a new tab: [Python documentation](https://docs.python.org/3/).
- A bare URL is linked automatically: https://www.python.org
- A link to a file in the page's `media/` folder is bundled into the zip:
  [hello.py](media/hello.py). The build fails if the file does not exist.
- A relative link to a file anywhere else is kept as written but not bundled,
  and the build does not check it: [skeleton.zip](downloads/skeleton.zip). Use
  this for files that are uploaded or moved separately from the page.
- A link to a section of this page: [Callouts](#callouts).
- An email link: <john@email.com>.

## Images

An image must be kept in the page's `media/` folder. It is optimized and
bundled into the page's zip.

![Markdown is built into a page zip](media/diagram.svg)

## Lists

### Unordered

- First item
- Second item
  - Nested item
  - Another nested item
    - Nested one level deeper
- Third item

### Ordered

1. Read the assignment description.
2. Write your code.
   1. Start from the skeleton.
   2. Run the public test cases.
3. Submit before the deadline.

### Task list

- [x] Download the skeleton code
- [x] Implement Task 1
- [ ] Implement Task 2
- [ ] Submit

### Mixed content

1. A list item can hold several paragraphs.

   Indent the following content to keep it inside the item.

   ```python
   print("Code blocks work inside a list item too.")
   ```

2. The numbering continues afterwards.

## Callouts

A blockquote whose first line is a marker becomes a callout. There are five
kinds.

> [!NOTE]
> Useful information that readers should know, even when skimming.

> [!TIP]
> Helpful advice for doing things better or more easily.

> [!IMPORTANT]
> Key information readers need to succeed.

> [!WARNING]
> Urgent information that needs immediate attention to avoid problems.

> [!CAUTION]
> Advises about the risks or negative outcomes of an action.

### Custom titles

Text after the marker on the same line becomes the callout's title. (GitHub's
own Markdown preview does not support titles and shows these two as plain
quotes; the built page renders them as callouts.)

> [!WARNING] Late submissions
> You lose 10% of the marks for each day after the deadline.

> [!TIP] Testing locally
> Run `python hello.py` before you submit.

### Rich content

A callout can contain any other Markdown.

> [!NOTE] What a callout can hold
> Text with **bold**, *italic* and `code`, and a list:
>
> - one
> - two
>
> ```python
> print("and a code block")
> ```
>
> As well as math: $a^2 + b^2 = c^2$.

## Blockquotes

A blockquote without a marker stays a plain quote.

> Programs must be written for people to read, and only incidentally for
> machines to execute.
>
> > Quotes can be nested.

## Code

### Inline code

Call `greet("world")` to get the string `"Hello, world!"`.

### Code blocks

Add a language after the opening fence for syntax highlighting.

```python
def factorial(n: int) -> int:
    """Return n! for a non-negative integer n."""
    if n <= 1:
        return 1
    return n * factorial(n - 1)


print(factorial(5))  # 120
```

```bash
python main.py < input.txt > output.txt
```

```json
{
  "name": "pa1",
  "tests": ["public", "hidden"]
}
```

A fence with no language is shown as plain text, which suits sample output:

```
Enter an expression: 1 + 2 * 3
Result: 7
```

A long line scrolls sideways inside its block instead of wrapping:

```python
result = evaluate(parse(tokenize("(1 + 2) * (3 + 4) - (5 + 6) * (7 + 8) + (9 + 10) * (11 + 12) - (13 + 14) * (15 + 16)")))
```

## Tables

| Operator | Meaning        | Example  | Result |
| -------- | -------------- | -------- | ------ |
| `+`      | Addition       | `7 + 2`  | `9`    |
| `-`      | Subtraction    | `7 - 2`  | `5`    |
| `*`      | Multiplication | `7 * 2`  | `14`   |
| `//`     | Floor division | `7 // 2` | `3`    |

### Column alignment

Colons in the separator row align a column.

| Left aligned | Centered | Right aligned |
| :----------- | :------: | ------------: |
| Task 1       |   Easy   |            20 |
| Task 2       |  Medium  |            30 |
| **Total**    |          |        **50** |

## Math

### Inline math

Write inline math between single dollar signs: the roots of
$ax^2 + bx + c = 0$ are given by $x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$.

### Display math

Write display math between double dollar signs on their own lines.

$$
\sum_{i=1}^{n} i = \frac{n(n+1)}{2}
$$

$$
f(n) =
\begin{cases}
1 & \text{if } n \le 1 \\
n \cdot f(n - 1) & \text{otherwise}
\end{cases}
$$

## Footnote references

A footnote reference looks like this[^1], and a footnote can have a
name[^named]. The notes are collected under a **Footnotes** heading that the
build adds at the bottom of the page.

[^1]: This is the first footnote.

[^named]: A named footnote, which can also hold **formatting** and `code`.

## Horizontal rules

Three dashes on their own line draw a rule between blocks.

---

The text continues after the rule.

## Collapsible sections

Plain HTML works too. A `<details>` element hides content until it is opened.

<details>
<summary>Show the hint</summary>

Leave a blank line after `<summary>` so the content is read as **Markdown**.

```python
print("Hidden until opened.")
```

</details>
