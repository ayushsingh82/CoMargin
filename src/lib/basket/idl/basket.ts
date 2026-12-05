/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/basket.json`.
 */
export type Basket = {
  "address": "BfFYcHFj4gqVTHU1jApvFNAEAgxHmasBJZ96JSvTE2bZ",
  "metadata": {
    "name": "basket",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "addMockMarket",
      "discriminator": [
        94,
        26,
        98,
        154,
        21,
        114,
        44,
        175
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "market",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  97,
                  114,
                  107,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "config.market_count",
                "account": "config"
              }
            ]
          }
        },
        {
          "name": "mockOracle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  111,
                  99,
                  107
                ]
              },
              {
                "kind": "account",
                "path": "market"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "symbol",
          "type": "string"
        },
        {
          "name": "price",
          "type": "u64"
        }
      ]
    },
    {
      "name": "addPythMarket",
      "discriminator": [
        91,
        228,
        112,
        8,
        215,
        189,
        62,
        79
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "market",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  97,
                  114,
                  107,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "config.market_count",
                "account": "config"
              }
            ]
          }
        },
        {
          "name": "priceUpdate"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "symbol",
          "type": "string"
        },
        {
          "name": "feedId",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "closeBasket",
      "discriminator": [
        193,
        180,
        238,
        204,
        116,
        243,
        127,
        45
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "basket"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "basket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  115,
                  107,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "account",
                "path": "basket.id",
                "account": "basket"
              }
            ]
          }
        },
        {
          "name": "marketA",
          "writable": true
        },
        {
          "name": "oracleA"
        },
        {
          "name": "marketB",
          "writable": true
        },
        {
          "name": "oracleB"
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "ownerUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "executeTrigger",
      "discriminator": [
        158,
        99,
        201,
        137,
        192,
        20,
        236,
        136
      ],
      "accounts": [
        {
          "name": "keeper",
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "basket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  115,
                  107,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "basket.owner",
                "account": "basket"
              },
              {
                "kind": "account",
                "path": "basket.id",
                "account": "basket"
              }
            ]
          }
        },
        {
          "name": "marketA",
          "writable": true
        },
        {
          "name": "oracleA"
        },
        {
          "name": "marketB",
          "writable": true
        },
        {
          "name": "oracleB"
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "ownerUsdc",
          "docs": [
            "Receives the payout when a trigger closes the whole basket."
          ],
          "writable": true
        },
        {
          "name": "keeperUsdc",
          "docs": [
            "Receives the liquidation reward."
          ],
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "faucet",
      "discriminator": [
        0,
        98,
        59,
        30,
        144,
        142,
        113,
        12
      ],
      "accounts": [
        {
          "name": "user",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "usdcMint",
          "writable": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "userUsdc",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "user"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "usdcMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "fundVault",
      "discriminator": [
        26,
        33,
        207,
        242,
        119,
        108,
        134,
        73
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "usdcMint",
          "writable": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "initialize",
      "discriminator": [
        175,
        175,
        109,
        31,
        13,
        152,
        155,
        237
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "usdcMint",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  117,
                  115,
                  100,
                  99
                ]
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "rent",
          "address": "SysvarRent111111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "params",
          "type": {
            "defined": {
              "name": "configParams"
            }
          }
        }
      ]
    },
    {
      "name": "liquidate",
      "discriminator": [
        223,
        179,
        226,
        125,
        48,
        46,
        39,
        74
      ],
      "accounts": [
        {
          "name": "keeper",
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "basket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  115,
                  107,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "basket.owner",
                "account": "basket"
              },
              {
                "kind": "account",
                "path": "basket.id",
                "account": "basket"
              }
            ]
          }
        },
        {
          "name": "marketA",
          "writable": true
        },
        {
          "name": "oracleA"
        },
        {
          "name": "marketB",
          "writable": true
        },
        {
          "name": "oracleB"
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "ownerUsdc",
          "docs": [
            "Receives the payout when a trigger closes the whole basket."
          ],
          "writable": true
        },
        {
          "name": "keeperUsdc",
          "docs": [
            "Receives the liquidation reward."
          ],
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "openBasket",
      "discriminator": [
        56,
        120,
        184,
        215,
        238,
        46,
        255,
        36
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "basket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  115,
                  107,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "arg",
                "path": "id"
              }
            ]
          }
        },
        {
          "name": "marketA",
          "writable": true
        },
        {
          "name": "oracleA"
        },
        {
          "name": "marketB",
          "writable": true
        },
        {
          "name": "oracleB"
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "ownerUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "id",
          "type": "u64"
        },
        {
          "name": "direction",
          "type": {
            "defined": {
              "name": "direction"
            }
          }
        },
        {
          "name": "marginA",
          "type": "u64"
        },
        {
          "name": "marginB",
          "type": "u64"
        }
      ]
    },
    {
      "name": "partialClose",
      "discriminator": [
        26,
        182,
        23,
        218,
        201,
        236,
        126,
        107
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "basket"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "basket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  115,
                  107,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "account",
                "path": "basket.id",
                "account": "basket"
              }
            ]
          }
        },
        {
          "name": "marketA",
          "writable": true
        },
        {
          "name": "oracleA"
        },
        {
          "name": "marketB",
          "writable": true
        },
        {
          "name": "oracleB"
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "ownerUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "legIndex",
          "type": "u8"
        },
        {
          "name": "bps",
          "type": "u16"
        }
      ]
    },
    {
      "name": "setMockPrice",
      "discriminator": [
        161,
        22,
        71,
        90,
        159,
        254,
        26,
        48
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "mockOracle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  111,
                  99,
                  107
                ]
              },
              {
                "kind": "account",
                "path": "mock_oracle.market",
                "account": "mockOracle"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "price",
          "type": "u64"
        }
      ]
    },
    {
      "name": "setTpSl",
      "discriminator": [
        243,
        36,
        162,
        182,
        44,
        224,
        216,
        34
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "basket"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "basket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  115,
                  107,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "account",
                "path": "basket.id",
                "account": "basket"
              }
            ]
          }
        },
        {
          "name": "marketA",
          "writable": true
        },
        {
          "name": "oracleA"
        },
        {
          "name": "marketB",
          "writable": true
        },
        {
          "name": "oracleB"
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "ownerUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "target",
          "type": "u8"
        },
        {
          "name": "tp",
          "type": "u64"
        },
        {
          "name": "sl",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateConfig",
      "discriminator": [
        29,
        158,
        252,
        191,
        10,
        83,
        219,
        99
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "params",
          "type": {
            "defined": {
              "name": "configParams"
            }
          }
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "basket",
      "discriminator": [
        219,
        79,
        107,
        135,
        231,
        243,
        218,
        248
      ]
    },
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "market",
      "discriminator": [
        219,
        190,
        213,
        55,
        0,
        227,
        198,
        154
      ]
    },
    {
      "name": "mockOracle",
      "discriminator": [
        208,
        74,
        71,
        99,
        160,
        22,
        158,
        240
      ]
    }
  ],
  "events": [
    {
      "name": "basketOpened",
      "discriminator": [
        161,
        104,
        34,
        96,
        168,
        152,
        101,
        38
      ]
    },
    {
      "name": "basketSettled",
      "discriminator": [
        22,
        159,
        173,
        52,
        171,
        199,
        209,
        155
      ]
    },
    {
      "name": "legClosed",
      "discriminator": [
        66,
        229,
        112,
        185,
        252,
        134,
        52,
        245
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "mathOverflow",
      "msg": "Math overflow"
    },
    {
      "code": 6001,
      "name": "oracleMismatch",
      "msg": "Oracle account does not match the market"
    },
    {
      "code": 6002,
      "name": "invalidOracle",
      "msg": "Oracle account has an invalid owner or layout"
    },
    {
      "code": 6003,
      "name": "oracleNotVerified",
      "msg": "Oracle price is not fully verified"
    },
    {
      "code": 6004,
      "name": "stalePrice",
      "msg": "Oracle price is too old"
    },
    {
      "code": 6005,
      "name": "invalidPrice",
      "msg": "Oracle price must be positive"
    },
    {
      "code": 6006,
      "name": "marketMismatch",
      "msg": "Market account does not match the basket leg"
    },
    {
      "code": 6007,
      "name": "duplicateMarket",
      "msg": "Both legs must use different markets"
    },
    {
      "code": 6008,
      "name": "zeroMargin",
      "msg": "Each leg needs a non-zero margin"
    },
    {
      "code": 6009,
      "name": "basketNotOpen",
      "msg": "Basket is not open"
    },
    {
      "code": 6010,
      "name": "legNotOpen",
      "msg": "Leg is not open"
    },
    {
      "code": 6011,
      "name": "invalidLeg",
      "msg": "Invalid leg index"
    },
    {
      "code": 6012,
      "name": "invalidCloseBps",
      "msg": "Close percentage must be between 1 and 10000 bps"
    },
    {
      "code": 6013,
      "name": "belowMaintenance",
      "msg": "Basket is below maintenance margin and must be liquidated"
    },
    {
      "code": 6014,
      "name": "notLiquidatable",
      "msg": "Basket is healthy and cannot be liquidated"
    },
    {
      "code": 6015,
      "name": "triggerNotHit",
      "msg": "No take-profit or stop-loss condition is met"
    },
    {
      "code": 6016,
      "name": "invalidTrigger",
      "msg": "TP/SL is on the wrong side of the entry price"
    },
    {
      "code": 6017,
      "name": "vaultInsufficient",
      "msg": "Vault does not hold enough USDC to pay out"
    },
    {
      "code": 6018,
      "name": "faucetCapExceeded",
      "msg": "Amount exceeds the faucet cap"
    },
    {
      "code": 6019,
      "name": "symbolTooLong",
      "msg": "Symbol is too long"
    },
    {
      "code": 6020,
      "name": "wrongOracleKind",
      "msg": "Oracle kind does not support this action"
    }
  ],
  "types": [
    {
      "name": "basket",
      "docs": [
        "One basket of legs sharing a single margin pool.",
        "PDA: [\"basket\", owner, id (u64 LE)]"
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "id",
            "type": "u64"
          },
          {
            "name": "direction",
            "type": {
              "defined": {
                "name": "direction"
              }
            }
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "basketStatus"
              }
            }
          },
          {
            "name": "leverage",
            "type": "u8"
          },
          {
            "name": "deposit",
            "docs": [
              "USDC the user deposited when opening."
            ],
            "type": "u64"
          },
          {
            "name": "collateral",
            "docs": [
              "Margin pool: deposit + realized PnL from closed parts. Can go negative."
            ],
            "type": "i64"
          },
          {
            "name": "legs",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "leg"
                  }
                },
                2
              ]
            }
          },
          {
            "name": "tpPnl",
            "docs": [
              "Basket-level triggers on total PnL (equity - deposit). 0 = not set.",
              "tp_pnl: close all when PnL >= tp_pnl. sl_pnl: close all when PnL <= -sl_pnl."
            ],
            "type": "u64"
          },
          {
            "name": "slPnl",
            "type": "u64"
          },
          {
            "name": "openedAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "basketOpened",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "basket",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "direction",
            "type": {
              "defined": {
                "name": "direction"
              }
            }
          },
          {
            "name": "deposit",
            "type": "u64"
          },
          {
            "name": "entryPrices",
            "type": {
              "array": [
                "u64",
                2
              ]
            }
          },
          {
            "name": "sizes",
            "type": {
              "array": [
                "u64",
                2
              ]
            }
          }
        ]
      }
    },
    {
      "name": "basketSettled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "basket",
            "type": "pubkey"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "basketStatus"
              }
            }
          },
          {
            "name": "equity",
            "docs": [
              "Final equity before payout."
            ],
            "type": "i64"
          },
          {
            "name": "payout",
            "docs": [
              "USDC sent to the owner."
            ],
            "type": "u64"
          },
          {
            "name": "liquidatorReward",
            "docs": [
              "USDC sent to the liquidator (0 unless liquidated)."
            ],
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "basketStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "closed"
          },
          {
            "name": "liquidated"
          }
        ]
      }
    },
    {
      "name": "closeReason",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "user"
          },
          {
            "name": "takeProfit"
          },
          {
            "name": "stopLoss"
          },
          {
            "name": "basketTakeProfit"
          },
          {
            "name": "basketStopLoss"
          },
          {
            "name": "liquidation"
          }
        ]
      }
    },
    {
      "name": "config",
      "docs": [
        "Global protocol settings. PDA: [\"config\"]"
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "usdcMint",
            "docs": [
              "Devnet test USDC mint (6 decimals). Config PDA is its mint authority."
            ],
            "type": "pubkey"
          },
          {
            "name": "vault",
            "docs": [
              "House vault token account. Holds trader collateral + house liquidity."
            ],
            "type": "pubkey"
          },
          {
            "name": "leverage",
            "docs": [
              "Leverage applied to every leg (demo: fixed 3x)."
            ],
            "type": "u8"
          },
          {
            "name": "mmrBps",
            "docs": [
              "Maintenance margin rate in bps of open notional (500 = 5%)."
            ],
            "type": "u16"
          },
          {
            "name": "liqRewardBps",
            "docs": [
              "Liquidator reward in bps of open notional, capped by remaining equity."
            ],
            "type": "u16"
          },
          {
            "name": "maxPriceAge",
            "docs": [
              "Max accepted age of an oracle price, in seconds."
            ],
            "type": "u32"
          },
          {
            "name": "faucetCap",
            "docs": [
              "Max test USDC one faucet call can mint (6 decimals)."
            ],
            "type": "u64"
          },
          {
            "name": "marketCount",
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "mintBump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "configParams",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "leverage",
            "type": "u8"
          },
          {
            "name": "mmrBps",
            "type": "u16"
          },
          {
            "name": "liqRewardBps",
            "type": "u16"
          },
          {
            "name": "maxPriceAge",
            "type": "u32"
          },
          {
            "name": "faucetCap",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "direction",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "long"
          },
          {
            "name": "short"
          }
        ]
      }
    },
    {
      "name": "leg",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "market",
            "type": "pubkey"
          },
          {
            "name": "size",
            "docs": [
              "Position size in token units, 6 decimals."
            ],
            "type": "u64"
          },
          {
            "name": "entryPrice",
            "docs": [
              "Entry price, USD 6 decimals."
            ],
            "type": "u64"
          },
          {
            "name": "margin",
            "docs": [
              "Margin the user allocated to this leg (sets its size; PnL is shared)."
            ],
            "type": "u64"
          },
          {
            "name": "tpPrice",
            "docs": [
              "Take-profit / stop-loss trigger prices. 0 = not set."
            ],
            "type": "u64"
          },
          {
            "name": "slPrice",
            "type": "u64"
          },
          {
            "name": "isOpen",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "legClosed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "basket",
            "type": "pubkey"
          },
          {
            "name": "leg",
            "type": "u8"
          },
          {
            "name": "sizeClosed",
            "type": "u64"
          },
          {
            "name": "price",
            "type": "u64"
          },
          {
            "name": "pnl",
            "type": "i64"
          },
          {
            "name": "reason",
            "type": {
              "defined": {
                "name": "closeReason"
              }
            }
          }
        ]
      }
    },
    {
      "name": "market",
      "docs": [
        "A tradeable token. PDA: [\"market\", index]"
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "index",
            "type": "u8"
          },
          {
            "name": "symbol",
            "type": {
              "array": [
                "u8",
                8
              ]
            }
          },
          {
            "name": "oracleKind",
            "type": {
              "defined": {
                "name": "oracleKind"
              }
            }
          },
          {
            "name": "oracle",
            "docs": [
              "Price account to read: a Pyth PriceUpdateV2 or a MockOracle."
            ],
            "type": "pubkey"
          },
          {
            "name": "feedId",
            "docs": [
              "Pyth feed id the price account must carry (ignored for Mock)."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "oiLong",
            "docs": [
              "Open interest in USDC notional at entry (6 decimals)."
            ],
            "type": "u64"
          },
          {
            "name": "oiShort",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "mockOracle",
      "docs": [
        "Admin-set price for a Mock market. PDA: [\"mock\", market]"
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "market",
            "type": "pubkey"
          },
          {
            "name": "price",
            "docs": [
              "USD price, 6 decimals."
            ],
            "type": "u64"
          },
          {
            "name": "publishTime",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "oracleKind",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "pyth"
          },
          {
            "name": "mock"
          }
        ]
      }
    }
  ]
};
