I want to create my own budgeting app that is for android. 

The features that I want are:

1. Manual Transaction Entry (a circular button + that is consistently seen throughout the tabs. On top of the footer tab):

When clicked, it will open a new screen which will show the following:

- Save and cancel section: On top is the "X cancel" on the top left and a "✓ Save" on the top right
- Below the save and cancel is a centered "Income | Expense | Transfer" which will dictate weather the transaction will be for Income, Expense, or Transfer from one account to another.
- Below the Income, Expense, Transfer tab, It should be Account and Category. If we are in the Income tab, The categories should be for Income, and if the tab is in Expense, the category should be for Expense, while for the transfer tab, it should show From and to Accounts.
- Below the account and category tab, it should be an Optional Notes.
- Below the Optional Notes is the calcutator/where the income or expense is inputed.
- Below the calcutator part, should be a small part the shows the date and time, which is also changeable
- Amount should be required to be saved

The feature are:
- Add income or Expense
- Transfer Money from one account to another account

---------------------------------------------------------------------------

The default header should be a 3 line button on the upper left that will be used to access the side bar. and beside it is a text called RE-Money

This part below should be accessible through a tab on the footer.

2. Records tab - This is where all the records of the transaction is recorded.

This section is the Header for both Records and Analysis tab which is below the default header.
- Below the Default header should be The month and year and is also able to go next or previous months.
- Below the Month and year section, is the Expense, Income, And Total Balance. This section shows how much has been spent for the month, Income for the month, and The total balance Including the previous months.


- Below the Expense, Income, Total Balance is the Records itself. It should show The Category and account on the left side while on the right side is the Amount. The amount color should be RED when it is an expense and the amount color should be GREEN when it is an income
- I should be able to delete a record which will take effect on everything, If I deleted an expense, The money from the expense should be returned to the account and it will also not show in the analysis tab and it will be removed from the "spent" part of the budget if the category is budgeted.

- all the records should be clickable and can be opened (floating card)


3. Analysis tab - This is where the chart is

- Below the header for both Records and Analysis, There should be a drop down button that switches between Expense overview and Income Overview.
- Below the drop down button should be a donut/pie chart that shows all the expenses or income depending which is picked on the drop down button.
- The legend should be the category used.
- Below the chart is the Record of the Expense/Income. Showing the Category, How much, and its percentage for the whole expense.

4. Budget Tab - This is where we set the budget for the month

- Instead of using the header that was used in Record and Analysis, The header should be  The month and year and is also able to go next or previous months. and below it is a Total budget on the left while on the right is Total spent.
- I should be able to set budget for all expense category.
- There should be a separation between Budgeted and Not budgeted Category (Budgeted should be on top).
- A budgeted category should show: Category name, Limit, Spent, and Remaining. There should also be a progress bar
- There should be a button that can copy the same budget from past months, not only last month, but even months before.

5. Accounts Tab - This is where All the accounts are.

- The header for this part should be The total of all accounts and below it is the Total expenses and Total Income.
- Below the header are the accounts. It should show the account name and balance. I should be able to Edit or delete the account.
- on the bottom, is a button that adds new account.
- Adding a new account should just open a floating card. The user should be able to input the initial amount (default is 0) and the name of the account (default untitled). The account should also have Icons.
- When adding a new account, the user can cancel or save the account.


6. Categories Tab - This part is for the categories which is separated by income category and expense category.

- The header should be the same with the accounts tab
- The income category should be the first one to be seen and below it is the expense category.
- below the expense category should be a button that adds a new category.
- Adding a new category should just open a floating card.
- When adding a category, There should be a button to state wether the category being made is income or expense. Below it is the Name of the category. And below the name is the Icon of the category.

---------------------------------------------------------------------------------------------

This part should be accessible on the openable sidebar

7. Debt Tab - This is where we put our debt and Credit

- On the debt tab, the header should be 2 tabs (Debt and Credit).
- On the Debt tab, There should be a button to add Debt.
- On the debt tab, it should show how much the user needs to pay for borrowed and How much the user must receive for lending.
- Adding debt should open a floating card that has the following: A Borrowing or Lending Button, The name of the debt, The Amount, The date, The expiration Date, an Optional account (if account was added, the borrowed or lend should reflect on the account and show in the records, Analysis and the header of records, analysis, accounts, and categories.), and Notes.
- The debt shown should show the name, How much was borrowed/lend, How much left to be setteled if it wasn't paid in full, the date if there was an expiration date included during the adding process, and a pay button.

- Amount should be requried.

- On the credit tab Should be 
- When adding a new credit, a floating card that has the following should open: Name of the credit card, The amout to be paid, Expiration, and note.

- For both debt and credit, when paying, a floating card should open, It should have the amount that will be paid, The account where the amount will be pulled from, The date and time when it was paid, and a note.
- Everything that is paid here should also show in the records tab.


8. Savings Tab - This is for the savings goals

- There should be 2 tabs, Running and Completed tab
- When adding a new savings goal, There should be an amount for the goal, Then the name of the goal, Initial amount, optional expiration date, and a note.
- When there is a savings, It should show the name, The goal amount, how much the the current savings is, the remaining amount needed to complete the goal, Withdraw and deposit.
- When the goal is completed, it should transfer to the completed tab. There should also be a progress bar.
- The deposit button whould have the amount, The account where the amount will be pulled off, the date and time when it was paid, and a note.
- The withdraw should be the same with deposite but it will give back the money instead of getting the money from the account.
- All the transaction here should also be recorded in the record.

-------------------------------------------------------------------------------------------------------

Tech stack will be:
- React Native + Expo SDK 58
- TypeScript
- SQLite + Expo SQLite
- Drizzle ORM
- Expo Router
- Lucide React Native



I want it so that I can install it on my android phone and everything should be local in the phone and internet access is not needed.



Also give me a prompt for opencode + deepseek API that would create the Architecture.


My phone is Android 13, so I want it to work with my phone.



Let me know if you have any questions or suggestion.
