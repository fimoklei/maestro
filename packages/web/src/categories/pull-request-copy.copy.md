# categories/pull-request-copy.ts

## Row

Propose to Harness

## View on Harness

View on Harness

## Pull request name

pull request #45

## Control · create

Create pull request

## Control · update

Update pull request

## Row blocked · first read running

Wait while Maestro checks GitHub for pull requests.

## Row sentence · first read running · empty list

Add or copy at least one category before creating a pull request.

## Row blocked · first read running · empty list

Add a category.

## Row sentence · start

Propose your categories for the connected Harness. This creates a pull request for review.

## Row sentence · empty list

Add or copy at least one category before creating a pull request.

## Row blocked · empty list

Add a category.

## Row sentence · list over the limits

Your list is too large for the Harness categories file. Delete categories before creating a pull request.

## Row blocked · list over the limits

Delete categories.

## Row sentence · Harness or GitHub unread

Maestro couldn't read the Harness or GitHub. Select Re-read Categories to try again.

## Row blocked · Harness or GitHub unread

Re-read Categories first.

## Row sentence · no usable origin

Your clone has no GitHub origin. Point the clone's origin at the Harness repository on GitHub, then select Re-read Categories.

## Row blocked · no usable origin

Point the clone's origin at GitHub first.

## Row sentence · another contributor's pull request open

mira has pull request #46 open for the Harness categories. Wait until it is merged or closed.

## Row blocked · another contributor's pull request open

Wait for pull request #46.

## Row sentence · pull request missing · list ready

The proposal branch is on GitHub without a pull request. You can create one from your current categories.

## Row sentence · pull request missing · empty list

The proposal branch is on GitHub without a pull request. You can create one from your current categories.

## Row blocked · pull request missing · empty list

Add a category.

## Row sentence · merged, not released · list ready

Pull request #45 was merged. Teammates will get these categories with the next Harness release.

## Row sentence · merged, not released · list over the limits

Pull request #45 was merged. Teammates will get these categories with the next Harness release.

## Row blocked · merged, not released · list over the limits

Delete categories.

## Row sentence · closed · by the operator

Pull request #45 was closed without merging. You can propose your current categories in a new pull request.

## Row sentence · closed · by another contributor

mira's pull request #45 was closed without merging. You can propose your current categories in a new pull request.

## Row sentence · own pull request open · waiting-for-review · list same

Pull request #45 is open and waiting for a reviewer. It already contains your current categories.

## Row sentence · own pull request open · waiting-for-review · list differs

Pull request #45 is open and waiting for a reviewer. Your categories differ from it. Update the pull request to send them.

## Row sentence · own pull request open · waiting-for-review · list empty

Pull request #45 is open and waiting for a reviewer. Add or copy at least one category before updating the pull request.

## Row blocked · own pull request open · waiting-for-review · list empty

Add a category.

## Row sentence · own pull request open · waiting-for-review · list over-limits

Pull request #45 is open and waiting for a reviewer. Your list is too large for the Harness categories file. Delete categories before creating a pull request.

## Row blocked · own pull request open · waiting-for-review · list over-limits

Delete categories.

## Row sentence · own pull request open · changes-requested · list same

A reviewer asked for changes on pull request #45. Change your categories, then update the pull request to send them.

## Row sentence · own pull request open · changes-requested · list differs

A reviewer asked for changes on pull request #45. Change your categories, then update the pull request to send them. Your categories differ from pull request #45.

## Row sentence · own pull request open · changes-requested · list empty

A reviewer asked for changes on pull request #45. Add or copy at least one category before updating the pull request.

## Row blocked · own pull request open · changes-requested · list empty

Add a category.

## Row sentence · own pull request open · changes-requested · list over-limits

A reviewer asked for changes on pull request #45. Your list is too large for the Harness categories file. Delete categories before creating a pull request.

## Row blocked · own pull request open · changes-requested · list over-limits

Delete categories.

## Create pull request body

This creates a pull request on GitHub that replaces the Harness categories with your list.

## Create pull request body · after a close · branch deleted

This creates a new pull request on GitHub that replaces the Harness categories with your list. Pull request #45 stays closed, and Maestro deletes its branch.

## Create pull request body · after a close · branch kept

This creates a new pull request on GitHub that replaces the Harness categories with your list. Pull request #45 stays closed.

## Comparing with the next release

Comparing with the next release…

## Compared with the next release

Compared with the next release

## Added to the Harness

Added to the Harness

## Deleted from the Harness

Deleted from the Harness

## Moved to another category

Moved to another category

## Group legend

Added to the Harness · 2

## Update pull request title

Update pull request #45

## Update pull request body

This updates your open pull request #45 with your current categories.

## Comparing with the pull request

Comparing with pull request #45…

## Compared with the pull request

Compared with pull request #45

## Added to the pull request

Added to the pull request

## Deleted from the pull request

Deleted from the pull request

## Same as the pull request

- Heading: Your categories match pull request #45
- Body: Change your categories before you update the pull request.

## Pull request unreadable

- Heading: Couldn't compare with pull request #45
- Body: The categories file in pull request #45 contains an error. Update the pull request.

## Items counted · skills and prompts

3 skills and 2 prompts

## Items counted · one skill

1 skill

## Merging deletes · several categories with items

- Heading: Merging deletes 4 Harness categories
- Body: The Harness then no longer has Debugging, Release, Review and Writing, and 3 skills and 2 prompts have no category.

## Merging deletes · one category with one item

- Heading: Merging deletes 1 Harness category
- Body: The Harness then no longer has Release, and 1 skill has no category.

## Merging deletes · one empty category

- Heading: Merging deletes 1 Harness category
- Body: The Harness then no longer has Writing.

## Same as the next release

- Heading: Your categories match the next release
- Body: A pull request would change nothing in the Harness.

## Next release unreadable

- Heading: Couldn't compare with the next release
- Body: The categories file in the next release contains an error. Your pull request replaces the whole file, so you can still create it.

## Pull request not opened

- Heading: Pull request not opened
- Body: Your categories are on the branch maestro/list.categories. Select Close, then select Create pull request to open one.

## Refusal · create · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## Refusal · create · categories-unreadable

- Heading: Couldn't read your categories
- Body: Select Close, then select Re-read Categories.

## Refusal · create · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.
- Detail: Releases are published as tags, read over https or ssh.

## Refusal · create · no-answer

- Heading: GitHub didn't respond
- Body: Select Close, then select Re-read Categories to see where the pull request stands.

## Refusal · create · list-empty

- Heading: No categories to propose
- Body: Add or copy at least one category before creating a pull request.

## Refusal · create · list-too-large

- Heading: Too many categories
- Body: Your list is too large for the Harness categories file. Delete categories before creating a pull request.

## Refusal · create · list-unchanged

- Heading: Your categories match the next release
- Body: A pull request would change nothing in the Harness.

## Refusal · create · proposed-by-other

- Heading: Another contributor's pull request is open
- Body: Nothing was pushed. Wait until it is merged or closed, then select Create pull request again.

## Refusal · create · request-unchanged

- Heading: Your categories match the next release
- Body: A pull request would change nothing in the Harness.

## Refusal · create · proposal-changed

- Heading: Pull request changed
- Body: Nothing was pushed. The pull request changed while this dialog was open. Select Close, then select Re-read Categories to see where it stands.

## Refusal · create · push-elsewhere

- Heading: Different push remote
- Body: Nothing was pushed. Point the clone's push remote at its origin.
- Detail: Maestro publishes only to the origin it reads from.

## Refusal · create · git-identity-missing

- Heading: Git author not set
- Body: Nothing was pushed. Run git config --global user.name "Your Name" and git config --global user.email "you@example.com", then select Create pull request again.
- Detail: Git needs a name and an email for every commit.

## Refusal · create · promote-failed

- Heading: Pull request not created
- Body: Your categories stay as they are. Select Close, then select Create pull request again.

## Refusal · create · push-failed-after-delete

- Heading: Pull request not created
- Body: Your categories stay as they are. Select Close, then select Create pull request again.

## Refusal · create · promote-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Create pull request again.
- Detail: Maestro proposes one change at a time.

## Refusal · create · no answer

- Heading: Pull request not confirmed
- Body: The Maestro server didn't respond, so the pull request may already be open. Select Close, then check the Harness screen.

## Comparison refused · create · no answer

- Heading: Couldn't compare with the next release
- Body: Select Close, then select Create pull request again.
- Detail: The Maestro server didn't respond.

## Refusal · update · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## Refusal · update · categories-unreadable

- Heading: Couldn't read your categories
- Body: Select Close, then select Re-read Categories.

## Refusal · update · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.
- Detail: Releases are published as tags, read over https or ssh.

## Refusal · update · no-answer

- Heading: GitHub didn't respond
- Body: Select Close, then select Re-read Categories to see where the pull request stands.

## Refusal · update · list-empty

- Heading: No categories to propose
- Body: Add or copy at least one category before creating a pull request.

## Refusal · update · list-too-large

- Heading: Too many categories
- Body: Your list is too large for the Harness categories file. Delete categories before creating a pull request.

## Refusal · update · list-unchanged

- Heading: Your categories match the next release
- Body: A pull request would change nothing in the Harness.

## Refusal · update · proposed-by-other

- Heading: Another contributor's pull request is open
- Body: Nothing was pushed. Wait until it is merged or closed, then select Update pull request again.

## Refusal · update · request-unchanged

- Heading: Your categories match pull request #45
- Body: Nothing was pushed.

## Refusal · update · proposal-changed

- Heading: Pull request changed
- Body: Nothing was pushed. The pull request changed while this dialog was open. Select Close, then select Re-read Categories to see where it stands.

## Refusal · update · push-elsewhere

- Heading: Different push remote
- Body: Nothing was pushed. Point the clone's push remote at its origin.
- Detail: Maestro publishes only to the origin it reads from.

## Refusal · update · git-identity-missing

- Heading: Git author not set
- Body: Nothing was pushed. Run git config --global user.name "Your Name" and git config --global user.email "you@example.com", then select Update pull request again.
- Detail: Git needs a name and an email for every commit.

## Refusal · update · promote-failed

- Heading: Pull request not updated
- Body: Your categories stay as they are. Select Close, then select Update pull request again.

## Refusal · update · push-failed-after-delete

- Heading: Pull request not updated
- Body: Your categories stay as they are. Select Close, then select Update pull request again.

## Refusal · update · promote-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Update pull request again.
- Detail: Maestro proposes one change at a time.

## Refusal · update · no answer

- Heading: Pull request not confirmed
- Body: The Maestro server didn't respond, so the pull request may already be updated. Select Close, then check the Harness screen.

## Comparison refused · update · no answer

- Heading: Couldn't compare with pull request #45
- Body: Select Close, then select Update pull request again.
- Detail: The Maestro server didn't respond.

## Refusal · create after a close · push-failed-after-delete

- Heading: Pull request not created
- Body: Your categories stay as they are. Select Close, then select Create pull request again.
- Detail: Maestro deleted the branch of pull request #45, then couldn't push a new branch. Pull request #45 stays closed.
