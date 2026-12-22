Feature: Shopping cart checkout
  As an online shopper
  I want to review my cart before paying
  So that I can catch mistakes before I place an order

  Background:
    Given I am signed in as "demo@example.com"
    And my cart contains the following items:
      | Item           | Quantity |
      | Espresso beans | 2        |
      | Ceramic mug    | 1        |

  Scenario: Review the cart before checkout
    Given I have added "Espresso beans" to my cart
    And I have added "Ceramic mug" to my cart
    When I open the shopping cart
    Then I should see 3 items in my cart
    And the order total should be "$38.50"

  Scenario: Remove an item from the cart
    Given I have added "Espresso beans" to my cart
    When I remove "Espresso beans" from my cart
    Then my cart should be empty
