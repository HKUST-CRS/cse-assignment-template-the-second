---
courseCode: COMP 1023
courseName: Introduction to Python Programming
assignmentCode: PA1
assignmentName: Mathematical Expression Evaluator

maintainers:
    - name: John Doe
      email: john@email.com
      note: Author
    - name: Jane Doe
      email: jane@email.com
      note: Maintainer

links:
    - name: Course Homepage
      link: "https://example.com"
    - name: ZINC
      link: "https://example.com"
      note: To submit your work for this assignment.
    - name: CSE Request System
      link: "https://example.com"
    - name: Python Documentation
      link: "https://docs.python.org/3/library"
---

![I am Programmer!](media/IamProgrammer!.png)

###### from https://github.com/SAWARATSUKI/KawaiiLogos

## Introduction

In this assignment, you will implement a mathematical expression evaluator in
Python. The evaluator takes a string representing a mathematical expression and
computes its value. Expressions can include basic arithmetic operations,
parentheses, and variables.

> [!NOTE]
> This assignment builds on the tokenizer you wrote in PA0. You may reuse your
> `tokenize()` function.

## Tokenization

The types of tokens are as follows:

- **Number**: a sequence of digits, _possibly_ containing a decimal point (e.g.
  `3`, `4.5`).
- **Operator**: one of `+`, `-`, `*`, `/`.
- **Parenthesis**: `(` or `)`.

An example of tokenization is as follows:

```python
def tokenize(expression):
    """Tokenize a mathematical expression into a list of tokens."""
    tokens = []
    for char in expression:
        if char.isspace():
            continue
        tokens.append(char)
    return tokens
```

## Parsing

A parse tree is a tree representation of the syntactic structure of a string of
tokens. For example, `3 + 4 * 5` parses as:

```text
  +
 / \
3   *
   / \
  4   5
```

> [!WARNING]
> Operator precedence matters. `*` and `/` bind tighter than `+` and `-`. Late
> submissions lose 10% per day.

## Evaluation

Evaluate the parse tree recursively. For a binary node with operator $\circ$ and
children $l$ and $r$, the value is $\text{eval}(l) \circ \text{eval}(r)$.

The value of a fully parenthesised sum is:

$$
E = \sum_{i=1}^{n} v_i
$$

The following table summarises the operators:

| Operator | Meaning        | Example      |
| -------- | -------------- | ------------ |
| `+`      | Addition       | `3 + 4` → 7  |
| `*`      | Multiplication | `4 * 5` → 20 |

## Tasks

- [x] Read the specification.
- [ ] Implement `tokenize()`.
- [ ] Implement `parse()`.
- [ ] Implement `evaluate()`.

> [!TIP]
> Write small unit tests for each function before wiring them together.

## Submission and Deadline

Submit your work through [ZINC](http://example.com) before the deadline.

## FAQ

**Can I use the `eval()` builtin?** No. The point of the assignment is to build
the evaluator yourself.
