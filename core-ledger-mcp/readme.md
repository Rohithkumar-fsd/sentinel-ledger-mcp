Suppose ACC1001001 (Arjun) and ACC1001002 (Priya) send money to each other at the exact same millisecond:

Thread 1 (ACC1001001 -> ACC1001002): Locks ACC1001001 first, then tries to lock ACC1001002.

Thread 2 (ACC1001002 -> ACC1001001): Locks ACC1001002 first, then tries to lock ACC1001001.